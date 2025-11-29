import { proto } from "@whiskeysockets/baileys";
import Message from "../../../models/Message";
import { getQuotedMessage } from "../../../utils/baileys-helpers";

const VerifyQuotedMessage = async (
  msg: proto.IWebMessageInfo
): Promise<Message | null> => {
  const quoted = getQuotedMessage(msg);

  if (!quoted || !quoted.stanzaId) return null;

  const quotedMsg = await Message.findOne({
    where: { messageId: quoted.stanzaId }
  });

  if (!quotedMsg) return null;

  return quotedMsg;
};

export default VerifyQuotedMessage;
