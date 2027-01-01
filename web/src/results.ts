const languages: Record<string, string> = {
  'en-US': 'English',
  'hi-IN': 'Hindi',
  'ta-IN': 'Tamil',
  'te-IN': 'Telugu',
  'kn-IN': 'Kannada',
  'ml-IN': 'Malayalam',
  'bn-BD': 'Bengali',
  'ur-PK': 'Urdu',
};

type Results = {
  size_mb: number | null;
  intents: number | null;
  test_rows_per_language: number | null;
  /** Fractions from 0 to 1, keyed by MASSIVE locale. */
  accuracy: Record<string, number | null>;
};

type Row = [name: string, value: string | null];

function fill(list: HTMLElement, rows: Row[]) {
  list.replaceChildren(
    ...rows.map(([name, value]) => {
      const row = document.createElement('div');
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = name;
      detail.textContent = value ?? 'Pending';
      detail.classList.toggle('pending', value === null);
      row.append(term, detail);
      return row;
    }),
  );
}

const show = (value: number | null, format: (n: number) => string) =>
  typeof value === 'number' ? format(value) : null;

export async function renderResults(facts: HTMLElement, accuracy: HTMLElement, note: HTMLElement) {
  try {
    const response = await fetch('results.json');
    if (!response.ok) throw new Error(String(response.status));
    const results = (await response.json()) as Results;
    fill(facts, [
      ['Model and tokenizer', show(results.size_mb, (n) => `${n} MB`)],
      ['Intents', show(results.intents, String)],
      ['Test sentences per language', show(results.test_rows_per_language, (n) => n.toLocaleString('en-IN'))],
    ]);
    const rows = Object.entries(results.accuracy).map(([locale, value]): Row => [
      languages[locale] ?? locale,
      show(value, (n) => `${(n * 100).toFixed(1)}%`),
    ]);
    fill(accuracy, rows);
    note.textContent = rows.some(([, value]) => value === null)
      ? 'Pending means the measurement has not been made yet.'
      : 'Share of MASSIVE test sentences where the top intent was correct.';
  } catch {
    note.textContent = 'The results file could not be loaded.';
  }
}
