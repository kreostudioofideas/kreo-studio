# Kreo Studio

App interna di Kreo Studio (kreostudio.it). Serve a preparare preventivi che i clienti firmano online e a consegnare loro i file.
React 18 + Vite + TypeScript + react-router-dom. Tutto lo stile è in `src/styles.css`.

## Avvio in locale

```bash
npm install
npm run dev
```

Apri http://localhost:8080

## Cosa fa

**Accesso**
- La pagina iniziale è il login: email e codice.
- Entra solo chi è nel team. Il primo amministratore è cristian@kreostudio.it.
- Gli amministratori gestiscono il team da Impostazioni → Team.

**Preventivi**
- Si scelgono una o più categorie (Sito web, Campagne, Social…, più quelle personalizzate). Le categorie servono solo allo studio: il cliente non le vede.
- Ogni preventivo parte da un foglio bianco. Struttura:
  - copertina;
  - "Il progetto";
  - galleria dei lavori;
  - opzioni A/B/C con voci e IVA;
  - "Come lavoriamo";
  - condizioni.
- Il cliente non vede le parti lasciate vuote.
- "Modifica a parole": comandi come "sconto 5%" o "scade tra 15 giorni".
- 8 stili grafici.
- Invio per email, WhatsApp o link.

**Altri documenti**: report mensile, brief, verbale, istruzioni per il cliente.

**Pagina del cliente** `/d/:id`
- Il cliente sceglie l'opzione e firma con un codice inviato via email.
- La firma riceve un'impronta SHA-256.
- C'è un attestato stampabile.

**Consegne** `/c/:id`
- File e versioni, password, scadenza.
- Player video con note al secondo e galleria foto.
- Download singolo o in zip.
- Il cliente può approvare o chiedere modifiche.
- Statistiche di visite e download.

## Stato attuale

I dati sono ancora salvati nel browser: localStorage, con i file in IndexedDB.
Per un uso reale con più persone e dispositivi serve collegare un database e uno spazio per i file (per esempio Supabase), sostituendo `src/lib/store.ts` e `src/lib/files.ts`.

## Struttura

- `src/lib/store.ts`: dati e accesso (da collegare al database)
- `src/lib/types.ts`: tipi dei dati
- `src/lib/templates.ts`: preventivo vuoto, altri documenti, stili
- `src/lib/ai.ts`: "Modifica a parole" (a regole, locale)
- `src/pages/`: pagine
- `src/components/`: layout e componenti
- `public/brand/`: logo e font Kreo
- `public/esempi/`: foto di esempio (Unsplash)
