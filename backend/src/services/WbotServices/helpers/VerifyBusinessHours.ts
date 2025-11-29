import { proto } from "@whiskeysockets/baileys";
import { fromUnixTime, parse, isWithinInterval } from "date-fns";
import Ticket from "../../../models/Ticket";
import ShowBusinessHoursAndMessageService from "../../TenantServices/ShowBusinessHoursAndMessageService";
import CreateMessageSystemService from "../../MessageServices/CreateMessageSystemService";
import { getMessageTimestamp } from "../../../utils/baileys-helpers";

const verifyBusinessHours = async (
  msg: proto.IWebMessageInfo | any,
  ticket: Ticket
): Promise<boolean> => {
  let isBusinessHours = true;

  if (ticket.status !== "closed" && !msg.key?.fromMe && !ticket.isGroup) {
    const tenant = await ShowBusinessHoursAndMessageService({
      tenantId: ticket.tenantId
    });

    const timestamp = getMessageTimestamp(msg);
    const dateMsg = fromUnixTime(timestamp);
    const businessDay: any = tenant.businessHours.find(
      (d: any) => d.day === dateMsg.getDay()
    );

    if (!businessDay) return isBusinessHours;

    if (businessDay.type === "O") return isBusinessHours;

    const isHoursFistInterval = isWithinInterval(dateMsg, {
      start: parse(businessDay.hr1, "HH:mm", new Date()),
      end: parse(businessDay.hr2, "HH:mm", new Date())
    });

    const isHoursLastInterval = isWithinInterval(dateMsg, {
      start: parse(businessDay.hr3, "HH:mm", new Date()),
      end: parse(businessDay.hr4, "HH:mm", new Date())
    });

    if (
      businessDay.type === "C" ||
      (!isHoursFistInterval && !isHoursLastInterval)
    ) {
      isBusinessHours = false;
      const messageData = {
        body: tenant.messageBusinessHours,
        fromMe: true,
        read: true,
        sendType: "bot",
        tenantId: ticket.tenantId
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
  return isBusinessHours;
};

export default verifyBusinessHours;
