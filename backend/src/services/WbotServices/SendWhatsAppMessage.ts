import { proto } from "@whiskeysockets/baileys";
import AppError from "../../errors/AppError";
import GetTicketWbot from "../../helpers/GetTicketWbot";
import GetWbotMessage from "../../helpers/GetWbotMessage";
import Message from "../../models/Message";
import Ticket from "../../models/Ticket";
import UserMessagesLog from "../../models/UserMessagesLog";
import { logger } from "../../utils/logger";

interface Request {
  body: string;
  ticket: Ticket;
  quotedMsg?: Message;
  userId?: number | string | undefined;
}

const SendWhatsAppMessage = async ({
  body,
  ticket,
  quotedMsg,
  userId
}: Request): Promise<proto.IWebMessageInfo> => {
  let quotedMessage: proto.IWebMessageInfo | undefined;
  if (quotedMsg) {
    const msg = await GetWbotMessage(ticket, quotedMsg.id);
    quotedMessage = msg as unknown as proto.IWebMessageInfo;
  }

  const wbot = await GetTicketWbot(ticket);
  const number = ticket.contact.number;
  const jid = ticket.isGroup ? `${number}@g.us` : `${number}@s.whatsapp.net`;

  try {
    const sentMessage = await wbot.sendMessage(
      jid,
      {
        text: body
      },
      {
        quoted: quotedMessage
      }
    );

    if (!sentMessage) {
      throw new Error("Message not sent");
    }

    await ticket.update({
      lastMessage: body,
      lastMessageAt: new Date().getTime()
    });

    try {
      if (userId) {
        await UserMessagesLog.create({
          messageId: sentMessage.key.id!,
          userId,
          ticketId: ticket.id
        });
      }
    } catch (error) {
      logger.error(`Error criar log mensagem ${error}`);
    }
    return sentMessage;
  } catch (err) {
    logger.error(`SendWhatsAppMessage | Error: ${err}`);
    throw new AppError("ERR_SENDING_WAPP_MSG");
  }
};

export default SendWhatsAppMessage;
