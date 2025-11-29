import fs from "fs";
import { proto } from "@whiskeysockets/baileys";
import AppError from "../../errors/AppError";
import GetTicketWbot from "../../helpers/GetTicketWbot";
import Ticket from "../../models/Ticket";
import UserMessagesLog from "../../models/UserMessagesLog";
import { logger } from "../../utils/logger";
import mime from "mime-types";

interface Request {
  media: Express.Multer.File;
  ticket: Ticket;
  userId: number | string | undefined;
}

const SendWhatsAppMedia = async ({
  media,
  ticket,
  userId
}: Request): Promise<proto.IWebMessageInfo> => {
  try {
    const wbot = await GetTicketWbot(ticket);
    const number = ticket.contact.number;
    const jid = ticket.isGroup ? `${number}@g.us` : `${number}@s.whatsapp.net`;

    const filePath = media.path;
    const mimetype = media.mimetype || mime.lookup(filePath);
    const fileName = media.originalname;

    let options: any;

    if (mimetype && mimetype.includes("image")) {
      options = { image: fs.readFileSync(filePath), caption: fileName };
    } else if (mimetype && mimetype.includes("video")) {
      options = { video: fs.readFileSync(filePath), caption: fileName };
    } else if (mimetype && mimetype.includes("audio")) {
      // Send as voice note (PTT) if it's audio
      options = {
        audio: fs.readFileSync(filePath),
        mimetype: mimetype || "audio/mp4",
        ptt: true
      };
    } else {
      options = {
        document: fs.readFileSync(filePath),
        mimetype: mimetype || "application/octet-stream",
        fileName
      };
    }

    const sentMessage = await wbot.sendMessage(jid, options);

    if (!sentMessage) {
      throw new Error("Media message not sent");
    }

    await ticket.update({
      lastMessage: media.filename,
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
    logger.error(`SendWhatsAppMedia | Error: ${err}`);
    throw new AppError("ERR_SENDING_WAPP_MSG");
  }
};

export default SendWhatsAppMedia;
