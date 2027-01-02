type GenderPalette = {
  accent: string;
  tintRgb: string;
  darkText: string;
};

const GENDER_PALETTES: Record<"Female" | "Male", GenderPalette> = {
  Female: {
    accent: "#FF007F",
    tintRgb: "255,0,127",
    darkText: "#531846",
  },
  Male: {
    accent: "#1D4ED8",
    tintRgb: "29,78,216",
    darkText: "#0F172A",
  },
};

function paletteFor(gender: string): GenderPalette {
  return gender === "Female" ? GENDER_PALETTES.Female : GENDER_PALETTES.Male;
}

export function npcGenderColor(gender: string): string {
  return paletteFor(gender).accent;
}

export function npcGenderTint(gender: string, opacity = 0.1): string {
  return `rgba(${paletteFor(gender).tintRgb},${opacity})`;
}

export function npcGenderDarkText(gender: string): string {
  return paletteFor(gender).darkText;
}
