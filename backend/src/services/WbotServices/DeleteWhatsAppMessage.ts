import AppError from "../../errors/AppError";
import GetWbotMessage from "../../helpers/GetWbotMessage";
import Message from "../../models/Message";
import Ticket from "../../models/Ticket";
import { getIO } from "../../libs/socket";
import GetTicketWbot from "../../helpers/GetTicketWbot";
import { proto } from "@whiskeysockets/baileys";
import { logger } from "../../utils/logger";

const DeleteWhatsAppMessage = async (
  id: string,
  messageId: string,
  tenantId: string | number
): Promise<void> => {
  if (!messageId || messageId === "null") {
    await Message.update(
      {
        isDeleted: true,
        status: "canceled"
      },
      { where: { id } }
    );
    const message = await Message.findByPk(id, {
      include: [
        {
          model: Ticket,
          as: "ticket",
          include: ["contact"],
          where: { tenantId }
        }
      ]
    });
    if (message) {
      const io = getIO();
      io.to(`tenant:${tenantId}:${message.ticket.id}`).emit(
        `tenant:${tenantId}:appMessage`,
        {
          action: "update",
          message,
          ticket: message.ticket,
          contact: message.ticket.contact
        }
      );
    }
    return;
  }
  const message = await Message.findOne({
    where: { messageId },
    include: [
      {
        model: Ticket,
        as: "ticket",
        include: ["contact"],
        where: { tenantId }
      }
    ]
  });

  if (!message) {
    throw new AppError("No message found with this ID.");
  }

  const { ticket } = message;
  const wbot = await GetTicketWbot(ticket);

  try {
    const msgToDelete = await GetWbotMessage(ticket, messageId);
    let key: proto.IMessageKey;

    if (msgToDelete) {
      key = (msgToDelete as unknown as proto.IWebMessageInfo).key;
    } else {
      key = {
        remoteJid: ticket.isGroup ? `${ticket.contact.number}@g.us` : `${ticket.contact.number}@s.whatsapp.net`,
        fromMe: message.fromMe,
        id: messageId
      };
    }

    await wbot.sendMessage(key.remoteJid!, { delete: key });
  } catch (err) {
    logger.error(`DeleteWhatsAppMessage | Error: ${err}`);
    throw new AppError("ERR_DELETE_WAPP_MSG");
  }

  await message.update({ isDeleted: true });

  const io = getIO();
  io.to(`tenant:${tenantId}:${message.ticket.id}`).emit(
    `tenant:${tenantId}:appMessage`,
    {
      action: "update",
      message,
      contact: ticket.contact
    }
  );
};

export default DeleteWhatsAppMessage;
