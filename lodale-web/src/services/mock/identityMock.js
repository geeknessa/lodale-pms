import { getDemoStore } from "../../lib/demoStore";

export const MOCK_NIN_NAMES = [
  "Deji Adeyemi",
  "Amina Bello",
  "Babajide Adeyemi",
  "Tunde Alabi",
  "Chinedu Okeke",
  "Ngozi Eze",
];

const FIRST_NAMES = [
  "Chukwudi", "Amina", "Oluwaseun", "Chioma", "Babajide", "Fatima",
  "Ibrahim", "Ngozi", "Tunde", "Yetunde", "Emeka", "Halima",
  "Kelechi", "Funke", "Sadiq", "Zainab", "Ikenna", "Folake",
];

const MIDDLE_NAMES = [
  "Emmanuel", "Aisha", "David", "Grace", "Funsho", "Zahra",
  "Musa", "Chidinma", "Adeola", "Bolanle", "Obinna", "Maryam",
];

const LAST_NAMES = [
  "Abubakar", "Bello", "Adebayo", "Okonkwo", "Ogundipe", "Ibrahim",
  "Nwosu", "Okafor", "Adeyemi", "Alabi", "Usman", "Coker",
  "Eze", "Salami", "Garba", "Ojo", "Nnamdi", "Lawal",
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

function simulateNameFromNin(cleanNin) {
  let hash = 0;
  for (let i = 0; i < cleanNin.length; i++) {
    hash = (hash * 31 + cleanNin.charCodeAt(i)) >>> 0;
  }
  const first = FIRST_NAMES[hash % FIRST_NAMES.length];
  const middle = MIDDLE_NAMES[(hash >> 4) % MIDDLE_NAMES.length];
  const last = LAST_NAMES[(hash >> 8) % LAST_NAMES.length];
  return `${first} ${middle} ${last}`;
}

export async function mockLookupNin(nin) {
  const clean = String(nin || "").replace(/\D/g, "");
  if (clean === "00000000000") {
    const err = new Error("NIN not found in NIMC directory.");
    err.code = "NOT_FOUND";
    throw err;
  }
  const storeUser = (getDemoStore().users || []).find((u) => u.nin === clean);
  const fullName = storeUser?.full_name || MOCK_NIN_RECORDS[clean] || simulateNameFromNin(clean);
  return { fullName };
}
