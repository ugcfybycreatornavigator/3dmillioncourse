export const brand = "3dmillionaire";

export function sender(address: string) {
  return { name: brand, address };
}

// Rebrand queued copy without changing email addresses or links.
function normalize(value: string) {
  return value.replace(/https?:\/\/\S+|\S+@\S+|\b(?:courseflow|3dmillionaire)\b/gi,
    word => /^(courseflow|3dmillionaire)$/i.test(word) ? brand : word);
}

export function brandedEmail(subject: string, body: string) {
  const title = normalize(subject).trim();
  const text = normalize(body).replace(/Team 3D Printing Millionaire\s*$/i, "Team " + brand);
  return {
    subject: title.includes(brand) ? title : title ? brand + " | " + title : brand,
    text: text.includes(brand) ? text : text + "\n\nTeam " + brand,
  };
}
