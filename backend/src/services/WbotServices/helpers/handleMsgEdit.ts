import { proto } from "@whiskeysockets/baileys";
import Message from "../../../models/Message";
import Ticket from "../../../models/Ticket";
import socketEmit from "../../../helpers/socketEmit";
import { logger } from "../../../utils/logger";

const handleMsgEdit = async (
  msg: proto.IWebMessageInfo,
  newBody: string
): Promise<void> => {
  try {
    const protocolMsg = msg.message?.protocolMessage;
    const messageId = protocolMsg?.key?.id;

    if (!messageId) return;

    const editedMsg = await Message.findOne({
      where: { messageId },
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

    if (!editedMsg) {
      return;
    }

    await editedMsg.update({ edited: newBody });

    const { ticket } = editedMsg;
    socketEmit({
      tenantId: ticket.tenantId,
      type: "chat:update",
      payload: editedMsg
    });

  } catch (err) {
    logger.error(`Error handling message edit for ID ${msg.key.id}. Error: ${err}`);
  }
}

export default handleMsgEdit;
