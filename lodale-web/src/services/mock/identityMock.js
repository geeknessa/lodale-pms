import { getDemoStore } from "../../lib/demoStore";

export const MOCK_NIN_NAMES = [
  "Deji Adeyemi",
  "Amina Bello",
  "Babajide Adeyemi",
  "Tunde Alabi",
  "Chinedu Okeke",
  "Ngozi Eze",
];

export const MOCK_NIN_RECORDS = {
  "12345678901": "Deji Adeyemi",
  "23456789012": "Ngozi Eze",
  "34567890123": "Chinedu Okeke",
  "45678901234": "Babajide Adeyemi",
  "56789012345": "Amina Bello",
  "67890123456": "Tunde Alabi",
  "11111111111": "Chukwudi Emmanuel Abubakar",
  "22222222222": "Amina Aisha Bello",
  "33333333333": "Oluwaseun David Adebayo",
  "44444444444": "Chioma Grace Okonkwo",
  "55555555555": "Babajide Funsho Ogundipe",
  "66666666666": "Fatima Zahra Ibrahim",
};

export async function mockLookupNin(nin) {
  const clean = String(nin || "").replace(/\D/g, "");
  const storeUser = (getDemoStore().users || []).find((u) => u.nin === clean);
  const fullName = storeUser?.full_name || MOCK_NIN_RECORDS[clean];
  if (!fullName) {
    const err = new Error("NIN not found in NIMC directory.");
    err.code = "NOT_FOUND";
    throw err;
  }
  return { fullName };
}
