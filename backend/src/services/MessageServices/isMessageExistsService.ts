import { proto } from "@whiskeysockets/baileys";
import Message from "../../models/Message";

const isMessageExistsService = async (
  msg: proto.IWebMessageInfo
): Promise<boolean> => {
  const messageId = msg.key.id;

  if (!messageId) return false;

  const exists = await Message.count({
    where: { messageId }
  });

  return exists > 0;
};

export default isMessageExistsService;
