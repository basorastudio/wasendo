import { join } from "path";
import fs from "fs";
import mime from "mime-types";
import { Op } from "sequelize";
import Message from "../../models/Message";
import Ticket from "../../models/Ticket";
import { logger } from "../../utils/logger";
import { sleepRandomTime } from "../../utils/sleepRandomTime";
import Contact from "../../models/Contact";
import GetWbotMessage from "../../helpers/GetWbotMessage";
import { proto, WASocket } from "@whiskeysockets/baileys";

interface Session extends WASocket {
  id: number;
}

const SendMessagesSystemWbot = async (
  wbot: Session,
  tenantId: number | string
): Promise<void> => {
  const where = {
    fromMe: true,
    messageId: { [Op.is]: null },
    status: "pending",
    [Op.or]: [
      {
        scheduleDate: {
          [Op.lte]: new Date()
        }
      },
      {
        scheduleDate: { [Op.is]: null }
      }
    ]
  };
  const messages = await Message.findAll({
    where,
    include: [
      {
        model: Contact,
        as: "contact",
        where: {
          tenantId,
          number: {
            [Op.notIn]: ["", "null"]
          }
        }
      },
      {
        model: Ticket,
        as: "ticket",
        where: {
          tenantId,
          [Op.or]: {
            status: { [Op.ne]: "closed" },
            isFarewellMessage: true
          },
          channel: "whatsapp",
          whatsappId: wbot.id
        },
        include: ["contact"]
      },
      {
        model: Message,
        as: "quotedMsg",
        include: ["contact"]
      }
    ],
    order: [["createdAt", "ASC"]]
  });

  for (const message of messages) {
    let quotedMessage: proto.IWebMessageInfo | undefined;
    const { ticket } = message;
    const contactNumber = ticket.contact.number;
    const jid = ticket.isGroup ? `${contactNumber}@g.us` : `${contactNumber}@s.whatsapp.net`;

    if (message.quotedMsg) {
      const inCache = await GetWbotMessage(
        ticket,
        message.quotedMsg.messageId
      );
      if (inCache) {
        quotedMessage = inCache;
      }
    }

    try {
      let sendedMessage: proto.IWebMessageInfo | undefined;

      if (message.mediaType !== "chat" && message.mediaName) {
        const customPath = join(__dirname, "..", "..", "..", "public");
        const mediaPath = join(customPath, message.mediaName);
        const mimetype = mime.lookup(mediaPath);
        const fileName = message.mediaName;

        let options: any;

        if (mimetype && mimetype.includes("image")) {
          options = { image: fs.readFileSync(mediaPath), caption: message.body };
        } else if (mimetype && mimetype.includes("video")) {
          options = { video: fs.readFileSync(mediaPath), caption: message.body };
        } else if (mimetype && mimetype.includes("audio")) {
          options = {
            audio: fs.readFileSync(mediaPath),
            mimetype: mimetype || "audio/mp4",
            ptt: true
          };
        } else {
          options = {
            document: fs.readFileSync(mediaPath),
            mimetype: mimetype || "application/octet-stream",
            fileName
          };
        }

        sendedMessage = await wbot.sendMessage(jid, options, { quoted: quotedMessage });
        logger.info("sendMessage media");
      } else {
        sendedMessage = await wbot.sendMessage(jid, { text: message.body }, { quoted: quotedMessage });
        logger.info("sendMessage text");
      }

      if (sendedMessage) {
        const messageToUpdate = {
          ...message,
          messageId: sendedMessage.key.id!,
          status: "sended"
        };

        await Message.update(
          { ...messageToUpdate },
          { where: { id: message.id } }
        );

        logger.info("Message Update");

        await sleepRandomTime({
          minMilliseconds: Number(process.env.MIN_SLEEP_INTERVAL || 500),
          maxMilliseconds: Number(process.env.MAX_SLEEP_INTERVAL || 2000)
        });

        logger.info("sendMessage", sendedMessage.key.id);
      }
    } catch (error) {
      const idMessage = message.id;
      const ticketId = message.ticket.id;

      if (error.code === "ENOENT") {
        await Message.destroy({
          where: { id: message.id }
        });
      }

      logger.error(
        `Error message is (tenant: ${tenantId} | Ticket: ${ticketId})`
      );
      logger.error(`Error send message (id: ${idMessage})::${error}`);
    }
  }
};

export default SendMessagesSystemWbot;
