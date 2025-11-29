import GetDefaultWhatsApp from "../../helpers/GetDefaultWhatsApp";
import { getWbot } from "../../libs/wbot";
import Contact from "../../models/Contact";
import { logger } from "../../utils/logger";
import { getContacts } from "../../libs/baileys-store";

const ImportContactsService = async (
  tenantId: string | number
): Promise<void> => {
  const defaultWhatsapp = await GetDefaultWhatsApp(tenantId);
  const wbot = getWbot(defaultWhatsapp.id);
  const store = (wbot as any).store;

  let phoneContacts;

  try {
    if (store) {
      phoneContacts = getContacts(store);
    }
  } catch (err) {
    logger.error(
      `Could not get whatsapp contacts from store. | Error: ${err}`
    );
  }

  if (phoneContacts) {
    await Promise.all(
      phoneContacts.map(async ({ id, name, notify }) => {
        if (id === "status@broadcast" || id.includes("g.us")) return null;
        const number = id.replace(/\D/g, "");
        const contactName = name || notify || number;

        const numberExists = await Contact.findOne({
          where: { number, tenantId }
        });

        if (numberExists) return null;

        return Contact.create({ number, name: contactName, tenantId });
      })
    );
  }
};

export default ImportContactsService;
