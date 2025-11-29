import { join } from "path";
import fs from "fs";
import mime from "mime-types";
import { WASocket } from "@whiskeysockets/baileys";
import Message from "../../models/Message";
import MessagesOffLine from "../../models/MessageOffLine";
import Ticket from "../../models/Ticket";
import { logger } from "../../utils/logger";
import SendWhatsAppMessage from "./SendWhatsAppMessage";
import { getIO } from "../../libs/socket";
import UserMessagesLog from "../../models/UserMessagesLog";

interface Session extends WASocket {
  id?: number;
}

const SendOffLineMessagesWbot = async (
  wbot: Session,
  tenantId: number | string
): Promise<void> => {
  const messages = await MessagesOffLine.findAll({
    include: [
      "contact",
      {
        model: Ticket,
        as: "ticket",
        where: { tenantId },
        include: ["contact"]
      },
      {
        model: Message,
        as: "quotedMsg",
        include: ["contact"]
      }
    ],
    order: [["updatedAt", "ASC"]]
  });
  const io = getIO();
  await Promise.all(
    messages.map(async message => {
      logger.info(`Send Message OffLine: ${message}`);
      try {
        if (message.mediaType !== "chat" && message.mediaName) {
          const customPath = join(__dirname, "..", "..", "..", "public");
          const mediaPath = join(
            process.env.PATH_OFFLINE_MEDIA || customPath,
            message.mediaName
          );

          const mimetype = mime.lookup(mediaPath);
          const fileName = message.mediaName;
          const { number } = message.ticket.contact;
          const jid = message.ticket.isGroup ? `${number}@g.us` : `${number}@s.whatsapp.net`;

          let options: any;
          if (mimetype && mimetype.includes("image")) {
            options = { image: fs.readFileSync(mediaPath), caption: message.body };
          } else if (mimetype && mimetype.includes("video")) {
            options = { video: fs.readFileSync(mediaPath), caption: message.body };
          } else if (mimetype && mimetype.includes("audio")) {
            options = { audio: fs.readFileSync(mediaPath), mimetype: mimetype || "audio/mp4", ptt: true };
          } else {
            options = { document: fs.readFileSync(mediaPath), mimetype: mimetype || "application/octet-stream", fileName };
          }

          const sendMessage = await wbot.sendMessage(jid, options);

          try {
            if (message.userId) {
              await UserMessagesLog.create({
                messageId: sendMessage!.key.id!,
                userId: message.userId,
                ticketId: message.ticketId
              });
            }
          } catch (error) {
            logger.error(`Error criar log mensagem ${error}`);
          }
        } else {
          await SendWhatsAppMessage({
            body: message.body,
            ticket: message.ticket,
            quotedMsg: message.quotedMsg,
            userId: message.userId
          });
        }
        await MessagesOffLine.destroy({ where: { id: message.id } });
        io.to(`${tenantId}-${message.ticketId.toString()}`).emit(
          `${tenantId}-appMessage`,
          {
            action: "delete",
            message
          }
        );
      } catch (error) {
        logger.error(`Error enviar messageOffLine: ${error}`);
      }
    })
  );
};

export default SendOffLineMessagesWbot;
