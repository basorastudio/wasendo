import { QueryTypes } from "sequelize";
import { getWbot } from "../../libs/wbot";
import Contact from "../../models/Contact";
import AppError from "../../errors/AppError";
import { logger } from "../../utils/logger";
import { getContacts } from "../../libs/baileys-store";

const SyncContactsWhatsappInstanceService = async (
  whatsappId: number,
  tenantId: number
): Promise<void> => {
  const wbot = getWbot(whatsappId);
  const store = (wbot as any).store;

  let contacts;

  try {
    if (store) {
      contacts = getContacts(store);
    }
  } catch (err) {
    logger.error(
      `Could not get whatsapp contacts from store. | Error: ${err}`
    );
  }

  if (!contacts) {
    throw new AppError("ERR_CONTACTS_NOT_EXISTS_WHATSAPP", 404);
  }

  try {
    const dataArray: object[] = [];
    await Promise.all(
      contacts.map(async ({ name, notify, id }) => {
        if (id === "status@broadcast" || id.includes("g.us")) return;
        const number = id.replace(/\D/g, "");
        const contactName = name || notify || number;

        if (contactName) {
          const contactObj = { name: contactName, number, tenantId };
          dataArray.push(contactObj);
        }
      })
    );

    if (dataArray.length) {
      const d = new Date().toJSON();
      const query = `INSERT INTO "Contacts" (number, name, "tenantId", "createdAt", "updatedAt") VALUES
        ${dataArray
          .map((e: any) => {
            const cleanedName = e.name.replace(/[^a-zA-Z0-9 ]+/g, '');
            return `('${e.number}',
            '${cleanedName}',
            '${e.tenantId}',
            '${d}'::timestamp,
            '${d}'::timestamp)`;
          })
          .join(",")}
        ON CONFLICT (number, "tenantId") DO NOTHING`;

      await Contact.sequelize?.query(query, {
        type: QueryTypes.INSERT
      });
    }
  } catch (error) {
    console.error(error);
    throw new Error(error);
  }
};

export default SyncContactsWhatsappInstanceService;
