import { proto } from "@whiskeysockets/baileys";
import socketEmit from "../../../helpers/socketEmit";
import Ticket from "../../../models/Ticket";
import CreateAutoReplyLogsService from "../../AutoReplyServices/CreateAutoReplyLogsService";
import ShowStepAutoReplyMessageService from "../../AutoReplyServices/ShowStepAutoReplyMessageService";
import VerifyActionStepAutoReplyService from "../../AutoReplyServices/VerifyActionStepAutoReplyService";
import CreateMessageSystemService from "../../MessageServices/CreateMessageSystemService";
import CreateLogTicketService from "../../TicketServices/CreateLogTicketService";
import { getMessageText } from "../../../utils/baileys-helpers";

const verifyAutoReplyActionTicket = async (
  msg: proto.IWebMessageInfo,
  ticket: Ticket
): Promise<void> => {
  const celularContato = ticket.contact.number;
  let celularTeste = "";
  const msgBody = getMessageText(msg);

  if (
    ticket.autoReplyId &&
    ticket.status === "pending" &&
    !msg.key.fromMe &&
    !ticket.isGroup
  ) {
    if (ticket.autoReplyId) {
      const stepAutoReplyAtual = await ShowStepAutoReplyMessageService(
        0,
        ticket.autoReplyId,
        ticket.stepAutoReplyId,
        undefined,
        ticket.tenantId
      );
      const actionAutoReply = await VerifyActionStepAutoReplyService(
        ticket.stepAutoReplyId,
        msgBody,
        ticket.tenantId
      );
      if (actionAutoReply) {
        await CreateAutoReplyLogsService(stepAutoReplyAtual, ticket, msgBody);

        if (actionAutoReply.action === 0) {
          await ticket.update({
            stepAutoReplyId: actionAutoReply.nextStepId
          });
          const stepAutoReply = await ShowStepAutoReplyMessageService(
            0,
            ticket.autoReplyId,
            actionAutoReply.nextStepId,
            undefined,
            ticket.tenantId
          );

          celularTeste = stepAutoReply.autoReply.celularTeste;
          if (
            (celularTeste &&
              celularContato?.indexOf(celularTeste.substr(1)) === -1) ||
            !celularContato
          ) {
            if (ticket.channel !== "telegram") {
              return;
            }
          }

          const messageData = {
            body: stepAutoReply.reply,
            fromMe: true,
            read: true,
            sendType: "bot"
          };
          await CreateMessageSystemService({
            msg: messageData,
            tenantId: ticket.tenantId,
            ticket,
            sendType: messageData.sendType,
            status: "pending"
          });
          return;
        }

        if (actionAutoReply.action === 1) {
          ticket.update({
            queueId: actionAutoReply.queueId,
            autoReplyId: null,
            stepAutoReplyId: null
          });

          await CreateLogTicketService({
            ticketId: ticket.id,
            type: "queue",
            queueId: actionAutoReply.queueId
          });
        }

        if (actionAutoReply.action === 2) {
          ticket.update({
            userId: actionAutoReply.userIdDestination,
            autoReplyId: null,
            stepAutoReplyId: null
          });
          await CreateLogTicketService({
            userId: actionAutoReply.userIdDestination,
            ticketId: ticket.id,
            type: "userDefine"
          });
        }

        socketEmit({
          tenantId: ticket.tenantId,
          type: "ticket:update",
          payload: ticket
        });

        if (actionAutoReply.replyDefinition) {
          const messageData = {
            body: actionAutoReply.replyDefinition,
            fromMe: true,
            read: true,
            sendType: "bot"
          };
          await CreateMessageSystemService({
            msg: messageData,
            tenantId: ticket.tenantId,
            ticket,
            sendType: messageData.sendType,
            status: "pending"
          });
        }
      } else {
        celularTeste = stepAutoReplyAtual.autoReply.celularTeste;
        if (
          (celularTeste &&
            celularContato?.indexOf(celularTeste.substr(1)) === -1) ||
          !celularContato
        ) {
          if (ticket.channel !== "telegram") {
            return;
          }
        }

        if (!ticket.isCreated) {
          const messageData = {
            body: "Desculpe! Não entendi sua resposta. Vamos tentar novamente! Escolha uma opção válida.",
            fromMe: true,
            read: true,
            sendType: "bot"
          };
          await CreateMessageSystemService({
            msg: messageData,
            tenantId: ticket.tenantId,
            ticket,
            sendType: messageData.sendType,
            status: "pending"
          });
        }

        const messageData = {
          body: stepAutoReplyAtual.reply,
          fromMe: true,
          read: true,
          sendType: "bot"
        };
        await CreateMessageSystemService({
          msg: messageData,
          tenantId: ticket.tenantId,
          ticket,
          sendType: messageData.sendType,
          status: "pending"
        });
      }
    }
  }
};

export default verifyAutoReplyActionTicket;
