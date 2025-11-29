import { proto } from "@whiskeysockets/baileys";
import { getMessageType } from "../../../utils/baileys-helpers";

const isValidMsg = (msg: proto.IWebMessageInfo): boolean => {
  if (msg.key.remoteJid === "status@broadcast") return false;

  const msgType = getMessageType(msg);

  if (
    msgType === "text" ||
    msgType === "audio" ||
    msgType === "video" ||
    msgType === "image" ||
    msgType === "document" ||
    msgType === "sticker" ||
    msgType === "location" ||
    msgType === "contact"
  ) {
    return true;
  }

  return false;
};

export default isValidMsg;
