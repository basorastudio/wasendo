import { proto } from "@whiskeysockets/baileys";
import Message from "../../../models/Message";
import Ticket from "../../../models/Ticket";
import socketEmit from "../../../helpers/socketEmit";
import { logger } from "../../../utils/logger";

const verifyRevoked = async (msg: proto.IWebMessageInfo): Promise<void> => {
  await new Promise(r => setTimeout(r, 500));

  const protocolMsg = msg.message?.protocolMessage;
  if (!protocolMsg || protocolMsg.type !== proto.Message.ProtocolMessage.Type.REVOKE) {
    return;
  }

  const messageId = protocolMsg.key?.id;
  if (!messageId) return;

  try {
    const message = await Message.findOne({
      where: {
        messageId
      },
      include: [
        "contact",
        {
          model: Ticket,
          as: "ticket",
          attributes: ["id", "tenantId", "apiConfig"]
        },
        {
          model: Message,
          as: "quotedMsg",
          include: ["contact"]
        }
      ]
    });

    if (!message) {
      return;
    }

    await message.update({ isDeleted: true });

    const { ticket } = message;
    socketEmit({
      tenantId: ticket.tenantId,
      type: "chat:update",
      payload: message
    });

  } catch (err) {
    logger.error(`Error Message Revoke. Err: ${err}`);
  }
};

export default verifyRevoked;
