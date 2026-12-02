const lettersAndDigits = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

export function personCodeInitials(familyName: string, givenName: string) {
  const familyInitial = lettersAndDigits(familyName)[0];
  const givenInitial = lettersAndDigits(givenName)[0];
  if (!familyInitial || !givenInitial) {
    throw new Error("Saisissez le nom et le prénom pour calculer les initiales du code.");
  }
  return `${familyInitial}${givenInitial}`;
}

export function businessCodeInitials(businessName: string) {
  const words = businessName
    .trim()
    .split(/\s+/)
    .map(lettersAndDigits)
    .filter(Boolean);
  const initials = words.length > 1
    ? `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}`
    : words[0]?.slice(0, 2) ?? "";
  if (initials.length !== 2) {
    throw new Error("Le nom commercial doit contenir au moins deux lettres ou chiffres.");
  }
  return initials;
}
