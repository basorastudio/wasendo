import { proto } from "@whiskeysockets/baileys";
import Contact from "../../../models/Contact";
import Ticket from "../../../models/Ticket";
import CreateMessageService from "../../MessageServices/CreateMessageService";
import VerifyQuotedMessage from "./VerifyQuotedMessage";
import { getMessageText, getMessageType, getMessageTimestamp } from "../../../utils/baileys-helpers";

const prepareLocation = (msg: proto.IWebMessageInfo): string => {
  const loc = msg.message?.locationMessage;
  if (!loc) return "";
  const gmapsUrl = `https://maps.google.com/maps?q=${loc.degreesLatitude}%2C${loc.degreesLongitude}&z=17`;
  return `${gmapsUrl}`;
};

const VerifyMessage = async (
  msg: proto.IWebMessageInfo,
  ticket: Ticket,
  contact: Contact
) => {
  const msgType = getMessageType(msg);
  let body = getMessageText(msg);

  if (msgType === "location") {
    body = prepareLocation(msg);
  }

  const quotedMsg = await VerifyQuotedMessage(msg);

  const messageData = {
    messageId: msg.key.id!,
    ticketId: ticket.id,
    contactId: msg.key.fromMe ? undefined : contact.id,
    body,
    fromMe: msg.key.fromMe || false,
    mediaType: msgType,
    read: msg.key.fromMe || false,
    quotedMsgId: quotedMsg?.id,
    timestamp: getMessageTimestamp(msg),
    status: "received"
  };

  await ticket.update({
    lastMessage: msgType === "location" ? "Localization" : body,
    lastMessageAt: new Date().getTime(),
    answered: msg.key.fromMe || false
  });

  await CreateMessageService({ messageData, tenantId: ticket.tenantId });
};

export default VerifyMessage;
