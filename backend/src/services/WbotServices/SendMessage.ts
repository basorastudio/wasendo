import { join } from "path";
import fs from "fs";
import mime from "mime-types";
import Message from "../../models/Message";
import { logger } from "../../utils/logger";
import { getWbot } from "../../libs/wbot";
import { proto } from "@whiskeysockets/baileys";
import GetWbotMessage from "../../helpers/GetWbotMessage";

const SendMessage = async (message: Message): Promise<void> => {
  logger.info(`SendMessage: ${message.id}`);
  const wbot = getWbot(message.ticket.whatsappId);
  let sendedMessage: proto.IWebMessageInfo | undefined;

  const { ticket } = message;
  const contactNumber = message.contact.number;
  const jid = `${contactNumber}@${ticket?.isGroup ? "g.us" : "s.whatsapp.net"}`;

  let quotedMessage: proto.IWebMessageInfo | undefined;
  if (message.quotedMsg) {
    const msg = await GetWbotMessage(ticket, message.quotedMsg.messageId);
    quotedMessage = msg as unknown as proto.IWebMessageInfo;
  }

  try {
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
    } else {
      sendedMessage = await wbot.sendMessage(jid, { text: message.body }, { quoted: quotedMessage });
    }

    if (sendedMessage) {
      const messageToUpdate = {
        ...message,
        messageId: sendedMessage.key.id!,
        status: "sended"
      };

      await Message.update({ ...messageToUpdate }, { where: { id: message.id } });
      logger.info("rabbit::sendedMessage", sendedMessage.key.id);
    }
  } catch (err) {
    logger.error(`SendMessage | Error: ${err}`);
  }
};

export default SendMessage;
