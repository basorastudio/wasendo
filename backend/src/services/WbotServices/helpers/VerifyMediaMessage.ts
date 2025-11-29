import { join } from "path";
import { promisify } from "util";
import { writeFile } from "fs";
import fs from "fs";
import { proto, WASocket } from "@whiskeysockets/baileys";
import Contact from "../../../models/Contact";
import Ticket from "../../../models/Ticket";
import ffmpeg from "fluent-ffmpeg";
import Message from "../../../models/Message";
import VerifyQuotedMessage from "./VerifyQuotedMessage";
import CreateMessageService from "../../MessageServices/CreateMessageService";
import { logger } from "../../../utils/logger";
import {
  downloadMediaMessage,
  getMessageText,
  getMessageType,
  getMessageMimetype,
  getDocumentFilename,
  getMessageTimestamp
} from "../../../utils/baileys-helpers";

ffmpeg.setFfmpegPath("/usr/bin/ffmpeg");
const writeFileAsync = promisify(writeFile);

const VerifyMediaMessage = async (
  msg: proto.IWebMessageInfo,
  ticket: Ticket,
  contact: Contact,
  wbot: WASocket
): Promise<Message | void> => {
  const quotedMsg = await VerifyQuotedMessage(msg);

  const buffer = await downloadMediaMessage(wbot, msg);

  if (!buffer) {
    logger.error(`ERR_WAPP_DOWNLOAD_MEDIA:: ID: ${msg.key.id}`);
    return;
  }

  const msgType = getMessageType(msg);
  const mimetype = getMessageMimetype(msg) || "";
  let filename = getDocumentFilename(msg);

  if (!filename) {
    const ext = mimetype.split("/")[1]?.split(";")[0] || "bin";
    filename = `${new Date().getTime()}.${ext}`;
  } else {
    const originalFilename = filename ? `-${filename}` : "";
    filename = `${new Date().getTime()}${originalFilename}`;
  }

  const inputFile = `./public/${filename}`;
  let outputFile: string;

  try {
    await writeFileAsync(
      join(__dirname, "..", "..", "..", "..", "public", filename),
      buffer
    );

    if (inputFile.endsWith(".ogg")) {
      outputFile = inputFile.replace(".ogg", ".mp3");

      await new Promise<void>((resolve, reject) => {
        ffmpeg(inputFile)
          .toFormat("mp3")
          .save(outputFile)
          .on("end", () => {
            resolve();
          })
          .on("error", (err: any) => {
            reject(err);
          });
      });

      fs.unlinkSync(inputFile);
      filename = outputFile.split('/').pop();
    }
  } catch (err: any) {
    logger.error(err);
    return;
  }

  const messageData = {
    messageId: msg.key.id!,
    ticketId: ticket.id,
    contactId: msg.key.fromMe ? undefined : contact.id,
    body: getMessageText(msg) || filename!,
    fromMe: msg.key.fromMe || false,
    read: msg.key.fromMe || false,
    mediaUrl: filename,
    mediaType: mimetype.split("/")[0],
    quotedMsgId: quotedMsg?.id,
    timestamp: getMessageTimestamp(msg),
    status: msg.key.fromMe ? "sended" : "received"
  };

  await ticket.update({
    lastMessage: getMessageText(msg) || filename!,
    lastMessageAt: new Date().getTime(),
    answered: msg.key.fromMe || false
  });

  const newMessage = await CreateMessageService({
    messageData,
    tenantId: ticket.tenantId
  });

  return newMessage;
};

export default VerifyMediaMessage;
