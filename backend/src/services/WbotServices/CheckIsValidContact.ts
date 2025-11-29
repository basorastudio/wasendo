import AppError from "../../errors/AppError";
import GetDefaultWhatsApp from "../../helpers/GetDefaultWhatsApp";
import { getWbot } from "../../libs/wbot";
import { logger } from "../../utils/logger";

const CheckIsValidContact = async (
  number: string,
  tenantId: string | number
): Promise<any> => {
  const defaultWhatsapp = await GetDefaultWhatsApp(tenantId);
  const wbot = getWbot(defaultWhatsapp.id);

  try {
    const [result] = await (wbot as any).onWhatsApp(number);

    if (!result?.exists) {
      throw new AppError("invalidNumber", 400);
    }

    return {
      _serialized: result.jid,
      user: result.jid.split("@")[0]
    };

  } catch (err: any) {
    logger.error(`CheckIsValidContact | Error: ${err}`);
    if (err.message === "invalidNumber") {
      throw new AppError("ERR_WAPP_INVALID_CONTACT");
    }
    throw new AppError("ERR_WAPP_CHECK_CONTACT");
  }
};

export default CheckIsValidContact;
