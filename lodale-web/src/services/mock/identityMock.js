export const MOCK_NIN_NAMES = [
  "Chukwudi Emmanuel Abubakar",
  "Amina Aisha Bello",
  "Oluwaseun David Adebayo",
  "Chioma Grace Okonkwo",
  "Babajide Funsho Ogundipe",
  "Fatima Zahra Ibrahim",
];

export const MOCK_NIN_RECORDS = {
  "12345678901": MOCK_NIN_NAMES[0],
  "11111111111": MOCK_NIN_NAMES[0],
  "22222222222": MOCK_NIN_NAMES[1],
  "33333333333": MOCK_NIN_NAMES[2],
  "44444444444": MOCK_NIN_NAMES[3],
  "55555555555": MOCK_NIN_NAMES[4],
  "66666666666": MOCK_NIN_NAMES[5],
};

export async function mockLookupNin(nin) {
  const clean = String(nin || "").replace(/\D/g, "");
  const fullName = MOCK_NIN_RECORDS[clean];
  if (!fullName) {
    const err = new Error("NIN not found in NIMC directory.");
    err.code = "NOT_FOUND";
    throw err;
  }
  return { fullName };
}
