# Arabic Calligraphy Font

A free Arabic display typeface with ribbon-like strokes, for headlines, logos and posters.

![Preview](preview.png)

## Features

- All 28 Arabic letters in their joining forms, plus ء أ إ آ ؤ ئ ى ة
- Automatic lam-alef ligatures: لا لأ لإ لآ
- Vowel marks: fatha, kasra, damma, tanwin, shadda, sukun, superscript alef
- Arabic-Indic digits ٠١٢٣٤٥٦٧٨٩ and basic punctuation
- Long swash on final ة and ه: Stylistic Set 1 (`ss01`) or Swash (`swsh`)

Latin letters, European digits, and the extra Persian and Urdu letters are not included.

## Install

- **Windows:** double-click `ArabicCalligraphyFont-Regular.ttf`, then choose Install.
- **macOS:** double-click the TTF, then choose Install in Font Book.

## Use on a website

```css
@font-face {
  font-family: "Arabic Calligraphy Font";
  src: url("ArabicCalligraphyFont-Regular.woff2") format("woff2");
}
h1 {
  font-family: "Arabic Calligraphy Font", serif;
  font-feature-settings: "ss01"; /* optional swash */
}
```

## License

Copyright 2026 Arabic Calligraphy. Licensed under the [SIL Open Font License 1.1](OFL.txt).
