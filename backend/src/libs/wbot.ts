/* eslint-disable camelcase */
import makeWASocket, {
  WASocket,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  Browsers,
  BaileysEventMap,
  useMultiFileAuthState
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import path from "path";
import { rm } from "fs/promises";
import { getIO } from "./socket";
import Whatsapp from "../models/Whatsapp";
import { logger } from "../utils/logger";
import SyncUnreadMessagesWbot from "../services/WbotServices/SyncUnreadMessagesWbot";
import Queue from "./Queue";
import AppError from "../errors/AppError";
import qrcode from "qrcode";
import { getAuthState, deleteAuthState } from "./baileys-auth";
import {
  makeInMemoryStore,
  bindStoreToSocket,
  BaileysStore
} from "./baileys-store";

interface Session extends WASocket {
  id: number;
  store: BaileysStore;
  checkMessages: any;
}

const sessions: Session[] = [];
const checking: any = {};

export const apagarPastaSessao = async (id: number | string): Promise<void> => {
  try {
    await deleteAuthState(String(id));
    logger.info(`Session folder deleted for ${id}`);
  } catch (error) {
    logger.error(`apagarPastaSessao:: Error deleting session ${id}:`, error);
  }
};

export const removeWbot = (whatsappId: number): void => {
  try {
    const sessionIndex = sessions.findIndex(s => s.id === whatsappId);
    if (sessionIndex !== -1) {
      const session = sessions[sessionIndex];
      session.end(undefined);
      sessions.splice(sessionIndex, 1);
      logger.info(`Session ${whatsappId} removed`);
    }
  } catch (err) {
    logger.error(`removeWbot | Error: ${err}`);
  }
};

const checkMessages = async (wbot: Session, tenantId: number | string) => {
  try {
    const isConnected = wbot && wbot.user;

    if (isConnected) {
      Queue.add("SendMessages", { sessionId: wbot.id, tenantId });
    }
  } catch (error) {
    logger.error(`ERROR: checkMessages Tenant: ${tenantId}::`, error);
  }
};

export const initWbot = async (whatsapp: Whatsapp): Promise<Session> => {
  return new Promise(async (resolve, reject) => {
    try {
      const io = getIO();
      const sessionName = whatsapp.name;
      const { tenantId } = whatsapp;

      // Load auth state
      const { state, saveCreds } = await getAuthState(String(whatsapp.id));

      // Get latest Baileys version
      const { version } = await fetchLatestBaileysVersion();

      // Create socket
      const sock = makeWASocket({
        version,
        logger: logger as any,
        printQRInTerminal: false,
        auth: {
          creds: state.creds,
          keys: makeCacheableSignalKeyStore(state.keys, logger as any)
        },
        browser: Browsers.ubuntu("Chrome"),
        generateHighQualityLinkPreview: true,
        syncFullHistory: false,
        markOnlineOnConnect: true,
        defaultQueryTimeoutMs: undefined
      }) as Session;

      sock.id = whatsapp.id;

      // Create and bind store
      const store = makeInMemoryStore();
      sock.store = store;
      bindStoreToSocket(sock, store);

      // Add to sessions
      const sessionIndex = sessions.findIndex(s => s.id === whatsapp.id);
      if (sessionIndex !== -1) {
        sessions.splice(sessionIndex, 1);
      }
      sessions.push(sock);

      // Save credentials on update
      sock.ev.on("creds.update", saveCreds);

      // Handle connection updates
      sock.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect, qr } = update;

        // QR Code
        if (qr) {
          if (whatsapp.status === "CONNECTED") return;

          logger.info(
            `Session QR CODE: ${sessionName}-ID: ${whatsapp.id}`
          );

          // Generate QR as data URL
          const qrDataUrl = await qrcode.toDataURL(qr);

          await whatsapp.update({
            qrcode: qrDataUrl,
            status: "qrcode",
            retries: 0
          });

          io.emit(`${tenantId}:whatsappSession`, {
            action: "update",
            session: whatsapp
          });
        }

        // Connection opened
        if (connection === "open") {
          logger.info(`Session: ${sessionName}-CONNECTED`);

          const wbotVersion = version?.join(".");
          const phoneNumber = sock.user?.id?.split(":")[0];

          await whatsapp.update({
            status: "CONNECTED",
            qrcode: "",
            retries: 0,
            number: phoneNumber,
            phone: {
              wbotVersion,
              wa_version: wbotVersion,
              me: sock.user
            }
          });

          io.emit(`${tenantId}:whatsappSession`, {
            action: "update",
            session: whatsapp
          });

          io.emit(`${tenantId}:whatsappSession`, {
            action: "readySession",
            session: whatsapp
          });

          // Send presence
          if (sock.user) {
            await sock.sendPresenceUpdate("available");
          }

          // Sync unread messages
          SyncUnreadMessagesWbot(sock, tenantId);

          resolve(sock);
        }

        // Connection closed
        if (connection === "close") {
          const shouldReconnect =
            (lastDisconnect?.error as Boom)?.output?.statusCode !==
            DisconnectReason.loggedOut;

          logger.info(
            `Session: ${sessionName} - Connection closed. Should reconnect: ${shouldReconnect}`
          );

          if (shouldReconnect) {
            // Retry connection
            const retry = whatsapp.retries;
            await whatsapp.update({
              status: "OPENING",
              retries: retry + 1
            });

            io.emit(`${tenantId}:whatsappSession`, {
              action: "update",
              session: whatsapp
            });

            // Remove from sessions to allow reinit
            removeWbot(whatsapp.id);

            // Don't reject, let the service layer handle reconnection
            setTimeout(() => {
              reject(new Error("Connection closed. Reconnecting..."));
            }, 3000);
          } else {
            // Logged out - clear session
            logger.info(`Session: ${sessionName} - Logged out`);

            await whatsapp.update({
              status: "DISCONNECTED",
              session: "",
              qrcode: ""
            });

            await apagarPastaSessao(whatsapp.id);

            io.emit(`${tenantId}:whatsappSession`, {
              action: "update",
              session: whatsapp
            });

            removeWbot(whatsapp.id);
            reject(new Error("Session logged out"));
          }
        }
      });

      // Set up message checking interval
      sock.checkMessages = setInterval(
        checkMessages,
        +(process.env.CHECK_INTERVAL || 5000),
        sock,
        tenantId
      );
    } catch (err) {
      logger.error(`initWbot error | Error: ${err}`);
      reject(err);
    }
  });
};

export const getWbot = (whatsappId: number): Session => {
  const sessionIndex = sessions.findIndex(s => s.id === whatsappId);
  if (sessionIndex === -1) {
    throw new AppError("ERR_WAPP_NOT_INITIALIZED");
  }

  return sessions[sessionIndex];
};
