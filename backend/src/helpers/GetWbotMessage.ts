import { proto } from "@whiskeysockets/baileys";
import Ticket from "../models/Ticket";
import GetTicketWbot from "./GetTicketWbot";
import AppError from "../errors/AppError";
import { logger } from "../utils/logger";
import { getMessage } from "../libs/baileys-store";

export const GetWbotMessage = async (
  ticket: Ticket,
  messageId: string
): Promise<proto.IWebMessageInfo | undefined> => {
  const wbot = await GetTicketWbot(ticket);

  // Access store attached to wbot in wbot.ts
  const store = (wbot as any).store;

  if (!store) {
    logger.error("Store not found in wbot");
    return undefined;
  }

  const jid = ticket.isGroup
    ? `${ticket.contact.number}@g.us`
    : `${ticket.contact.number}@s.whatsapp.net`;

  try {
    const msg = getMessage(store, jid, messageId);

    if (!msg) {
      logger.warn(`Message ${messageId} not found in store for ${jid}`);
      return undefined;
    }

    return msg;
  } catch (err) {
    logger.error(err);
    throw new AppError("ERR_FETCH_WAPP_MSG");
  }
};

export default GetWbotMessage;
