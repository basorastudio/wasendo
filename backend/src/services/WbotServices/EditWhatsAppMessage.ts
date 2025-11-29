import AppError from "../../errors/AppError";
import GetWbotMessage from "../../helpers/GetWbotMessage";
import Message from "../../models/Message";
import Ticket from "../../models/Ticket";
import { getIO } from "../../libs/socket";
import GetTicketWbot from "../../helpers/GetTicketWbot";
import { proto } from "@whiskeysockets/baileys";

const EditWhatsAppMessage = async (
  id: string,
  messageId: string,
  tenantId: string | number,
  newBody: string
): Promise<void> => {

  if (!id || id === "null") {
    throw new AppError("ERR_NO_MESSAGE_ID_PROVIDED");
  }
  const message = await Message.findOne({
    where: { messageId: messageId },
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

  const messageAgeInMinutes = (new Date().getTime() - new Date(message.createdAt).getTime()) / 60000;
  if (messageAgeInMinutes > 15) {
    throw new AppError("ERR_EDITING_WAPP_MSG");
  }

  if (message.edited !== null) {
    throw new AppError("ERR_EDITING_WAPP_MSG");
  }

  const { ticket } = message;
  const wbot = await GetTicketWbot(ticket);

  try {
    const msgToEdit = await GetWbotMessage(ticket, messageId);
    let key: proto.IMessageKey;

    if (msgToEdit) {
      key = (msgToEdit as unknown as proto.IWebMessageInfo).key;
    } else {
      key = {
        remoteJid: ticket.isGroup ? `${ticket.contact.number}@g.us` : `${ticket.contact.number}@s.whatsapp.net`,
        fromMe: message.fromMe,
        id: messageId
      };
    }

    await wbot.sendMessage(key.remoteJid!, { edit: key, text: newBody });

  } catch (err) {
    throw new AppError("ERR_EDITING_WAPP_MSG");
  }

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

export default EditWhatsAppMessage;
