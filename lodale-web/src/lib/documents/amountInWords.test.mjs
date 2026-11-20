import test from "node:test";
import assert from "node:assert/strict";
import { amountInWords } from "./amountInWords.js";

test("amountInWords formats standard Naira amounts", () => {
  assert.equal(amountInWords(0), "Zero Naira Only");
  assert.equal(amountInWords(1400000), "One Million, Four Hundred Thousand Naira Only");
  assert.equal(amountInWords(350000), "Three Hundred Fifty Thousand Naira Only");
  assert.equal(amountInWords(12500.5), "Twelve Thousand, Five Hundred Naira and Fifty Kobo Only");
});

