export type Example = { language: string; lang: string; text: string; meaning: string; rtl?: true; untrained?: true };

export const examples: Example[] = [
  { language: 'Hindi', lang: 'hi', text: 'कल सुबह छह बजे का अलार्म लगा दो', meaning: 'set an alarm for six tomorrow' },
  { language: 'Hinglish', lang: 'hi-Latn', text: 'light band kar do', meaning: 'turn off the light' },
  { language: 'Tamil', lang: 'ta', text: 'இன்று மழை வருமா', meaning: 'will it rain today' },
  { language: 'Telugu', lang: 'te', text: 'లైట్లు ఆపేయి', meaning: 'turn off the lights' },
  { language: 'Kannada', lang: 'kn', text: 'ಒಂದು ಹಾಡು ಹಾಕು', meaning: 'play a song' },
  { language: 'Malayalam', lang: 'ml', text: 'അമ്മയ്ക്ക് ഒരു ഇമെയിൽ അയക്കുക', meaning: 'send mother an email' },
  { language: 'Bengali', lang: 'bn', text: 'একটা গান চালাও', meaning: 'play a song' },
  { language: 'Urdu', lang: 'ur', text: 'کل صبح سات بجے مجھے جگا دینا', meaning: 'wake me at seven tomorrow', rtl: true },
  { language: 'English', lang: 'en', text: 'what is the weather like today', meaning: 'check the weather' },
  { language: 'Gujarati', lang: 'gu', text: 'આજે વરસાદ પડશે?', meaning: 'will it rain today', untrained: true },
];
