const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

const SCALES = ["", "Thousand", "Million", "Billion", "Trillion"];

function chunkToWords(num) {
  const parts = [];
  const hundreds = Math.floor(num / 100);
  const rem = num % 100;
  if (hundreds > 0) {
    parts.push(`${ONES[hundreds]} Hundred`);
  }
  if (rem > 0) {
    if (rem < 20) {
      parts.push(ONES[rem]);
    } else {
      const ten = Math.floor(rem / 10);
      const one = rem % 10;
      parts.push(one > 0 ? `${TENS[ten]}-${ONES[one]}` : TENS[ten]);
    }
  }
  return parts.join(" ");
}

function integerToWords(n) {
  if (n === 0) return "Zero";
  const groups = [];
  let val = n;
  let scaleIdx = 0;
  while (val > 0) {
    const chunk = val % 1000;
    if (chunk > 0) {
      const words = chunkToWords(chunk);
      const scale = SCALES[scaleIdx];
      groups.unshift(scale ? `${words} ${scale}` : words);
    }
    val = Math.floor(val / 1000);
    scaleIdx += 1;
  }
  return groups.join(", ");
}

export function amountInWords(amount) {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric) || numeric < 0) return "Zero Naira Only";
  const rounded = Math.round(numeric * 100) / 100;
  const naira = Math.floor(rounded);
  const kobo = Math.round((rounded - naira) * 100);
  const nairaText = `${integerToWords(naira)} Naira`;
  if (kobo > 0) {
    return `${nairaText} and ${integerToWords(kobo)} Kobo Only`;
  }
  return `${nairaText} Only`;
}

