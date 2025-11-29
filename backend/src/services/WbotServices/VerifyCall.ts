import { WACallEvent, WASocket } from "@whiskeysockets/baileys";
import { logger } from "../../utils/logger";
import FindOrCreateTicketService from "../TicketServices/FindOrCreateTicketService";
import Setting from "../../models/Setting";
import ShowWhatsAppService from "../WhatsappService/ShowWhatsAppService";
import VerifyContact from "./helpers/VerifyContact";
import CreateMessageSystemService from "../MessageServices/CreateMessageSystemService";

interface Session extends WASocket {
  id: number;
}

const VerifyCall = async (call: WACallEvent, wbot: Session): Promise<void> => {
  return new Promise<void>((resolve, reject) => {
    (async () => {
      const messageDefault =
        "As chamadas de voz e vídeo estão desabilitas para esse WhatsApp, favor enviar uma mensagem de texto.";
      let settings;

      try {
        const whatsapp = await ShowWhatsAppService({ id: wbot.id });
        const { tenantId } = whatsapp;

        const query = `
          select s."key", s.value, w."tenantId" from "Whatsapps" w
          inner join "Tenants" t on w."tenantId" = t.id
          inner join "Settings" s on t.id = s."tenantId"
          where w.id = '${wbot.id}'
          and s."key" in ('rejectCalls', 'callRejectMessage')
        `;
        settings = await Setting.sequelize?.query(query);
        if (settings?.length) {
          settings = settings[0];
        }

        const rejectCalls =
          settings.find((s: any) => s.key === "rejectCalls")?.value === "enabled" ||
          false;

        const callRejectMessage =
          settings.find((s: any) => s.key === "callRejectMessage")?.value ||
          messageDefault;

        if (!rejectCalls) {
          resolve();
          return;
        }

        if (call.status === "offer") {
          await wbot.rejectCall(call.id, call.from);

          const contact = await VerifyContact(call.from, wbot, tenantId);
          const ticket = await FindOrCreateTicketService({
            contact,
            whatsappId: wbot.id!,
            unreadMessages: 1,
            tenantId,
            channel: "whatsapp"
          });

          await CreateMessageSystemService({
            msg: {
              body: callRejectMessage,
              fromMe: true,
              read: true,
              sendType: "bot"
            },
            tenantId: ticket.tenantId,
            ticket,
            sendType: "call",
            status: "pending"
          });
        }

        resolve();
      } catch (err) {
        logger.error(err);
        reject(err);
      }
    })();
  });
};

export default VerifyCall;
