# Guida a Nonpaper

Tutto quello che serve per cominciare, nell'ordine in cui ti servirà. Se qualcosa non va come scritto qui, [dimmelo su GitHub](https://github.com/nonpaper-app/nonpaper/issues).

## Installare

**Nel browser** non c'è niente da installare: apri [la versione web](../../app/?lang=it) in Chrome, Edge o Arc. Safari e Firefox non possono salvare in una cartella del computer, quindi lì usa l'app.

**L'app** per Mac, Windows e Linux si scarica dalla [pagina principale](../). Non è firmata da Apple né da Microsoft (Nonpaper è un progetto senza scopo di lucro), quindi la prima volta il sistema chiede conferma:

- **Mac**: apri il `.dmg` e trascina Nonpaper in Applicazioni. Aprila: macOS la blocca. Vai in **Impostazioni di Sistema → Privacy e sicurezza**, scorri in basso e clicca **Apri comunque**.
- **Windows**: se compare «Windows ha protetto il PC», clicca **Ulteriori informazioni → Esegui comunque**.
- **Linux**: l'AppImage va resa eseguibile (tasto destro → Proprietà → Permessi), poi si apre con un doppio clic. Per Ubuntu, Debian e Mint c'è anche il `.deb`.

Si fa una volta sola. Quando esce una versione nuova, l'app te lo dice in basso, con il link per scaricarla.

## Il primo progetto

All'apertura trovi un progetto di esempio, *Il guardiano del faro*: puoi toccare tutto, le modifiche non vengono salvate.

Per cominciare il tuo: menu **Progetto** (in alto a sinistra, sul titolo) → **Nuovo progetto**. Scegli il titolo, il tipo (romanzo, sceneggiatura o saggio) e la cartella che lo conterrà, per esempio Documenti. Nonpaper crea «Titolo.non» e da lì **salva da solo** a ogni modifica: non c'è un pulsante Salva. Lo stato è in basso a destra.

**Hai già un testo?** Il **+** accanto a «Manoscritto» → **Importa un manoscritto** accetta Word (.docx), LibreOffice (.odt) e PDF. Capitoli e scene vengono dai titoli del documento, oppure da righe come «Capitolo 3» e dai separatori `* * *`. Corsivi e note a piè di pagina restano. Prima di importare vedi l'anteprima, e niente entra nel progetto finché non confermi. Da Pages e Google Docs scarica il testo in formato Word.

Per riaprire un progetto: **Progetto → Apri un progetto…**. Sul Mac un progetto `.non` appare come un documento unico: un doppio clic nel Finder lo apre in Nonpaper.

## Il binder

La colonna di sinistra contiene tutto il progetto, in sezioni:

- **Manoscritto**: parti, capitoli e scene, nell'ordine del libro.
- **Materiali**: appunti, PDF e foto. Trascina qui i file dal computer.
- **Personaggi** e **Luoghi**: una scheda per ognuno.
- **Mappe**: chi conosce chi, idee collegate.
- **Tavole**: piante, schizzi, disegni.

Il **+** accanto al nome di una sezione aggiunge una voce: nel Manoscritto scegli scena, capitolo o parte. Una voce nuova si apre con il nome pronto da scrivere.

Il **…** su ogni voce la rinomina (anche con doppio clic o F2), la sposta su o giù, o la elimina. Prima di eliminare chiede conferma; subito dopo, in basso, c'è **Annulla**.

## Scrivere

Ogni scena è una pagina. In cima ci sono titolo, sinossi e stato (da scrivere, bozza, in revisione, definitiva); sotto, il testo.

In alto a destra scegli la modalità:

- **Scrittura**: solo tu e la pagina. L'AI resta fuori dalla stanza.
- **Revisione**: si apre il pannello di destra con taccuino, versioni, ricerca, consulente e bozze.

Nella barra in basso vedi le parole della scena, del manoscritto e l'obiettivo del giorno (si imposta in **Impostazioni → Scrittura**). Dalle impostazioni scegli anche lo stile della pagina e la dimensione del testo; lo stile **Notturno** si può accendere da solo la sera.

**Versioni**: nel pannello di destra salvi lo stato di una scena prima di riscriverla, e torni indietro quando vuoi.

**Dettatura**: il microfono in basso sulla pagina. Funziona con la dettatura del sistema, oppure con un modello che gira sul tuo computer (Impostazioni → Dettatura).

## Vedere la storia dall'alto

Le viste in alto:

- **Bacheca**: le scene di un capitolo come schede, con i post-it. Trascina le schede per cambiare l'ordine.
- **Linea del tempo**: le scene sulla data in cui succedono, divise per filoni. Con **E se…?** provi un ramo alternativo senza toccare il manoscritto, e lo adotti se ti convince.
- **Mappe**: chi conosce chi. Trascina dal bordo di una scheda a un'altra per collegarle.
- **Luoghi**: la mappa di tutti i luoghi del progetto.
- **Il libro**: il manoscritto impaginato, come lo leggerà chi lo compra.

## Luoghi e mappe

Ogni luogo ha la sua scheda con una mappa. Per dire dove si trova:

- scrivi un indirizzo o un nome nel campo **Cerca** sopra la mappa e premi Invio;
- oppure incolla delle coordinate o un link di Google Maps o OpenStreetMap;
- oppure clicca sulla mappa.

Sotto la mappa trovi le coordinate. Se nelle impostazioni hai indicato l'anno della storia, **Com'era nel…** mostra la mappa storica di quegli anni.

Nella **mappa dei luoghi** puoi cercare un posto e creare lì un luogo nuovo con **Nuovo luogo qui**. Nell'app desktop puoi anche **salvare la zona dei luoghi nel progetto**: lì la mappa funziona senza connessione.

Una scena collegata a un luogo mostra in cima alba, tramonto e fase della luna di quel giorno; per le date dal 1940 in poi, anche il meteo.

## Sceneggiature

Scegli **Sceneggiatura** come tipo di progetto. Mentre scrivi, il formato si sistema da solo: intestazione di scena, azione, personaggio, dialogo. Con **Tab** e **Invio** passi da un elemento all'altro.

Per ogni scena c'è lo **storyboard**: inquadrature disegnate a mano o con una foto, con il taglio e le battute. L'animatic le fa scorrere in sequenza. Il copione si esporta in PDF, Fountain, Final Draft e Word.

## Saggi, note e bibliografia

Nei progetti **Saggio** inserisci una nota a piè di pagina con **⌘⌥F** (Ctrl+Alt+F su Windows e Linux). Le note sono numerate da sole e si scrivono in fondo al foglio.

Se usi **Zotero** (Impostazioni → Collegamenti), cerchi un riferimento dal pannello e lo citi con un clic: la bibliografia si compone da sola nell'esportazione.

## Ricerca e consulente

Nel pannello di destra, in modalità Revisione:

- **Ricerca**: fai una domanda a più servizi AI insieme e confronti le risposte con le loro fonti. Quello che ti serve lo salvi nei Materiali.
- **Consulente**: un lettore che commenta la scena, senza mai scriverla al posto tuo.

Servono le chiavi dei servizi che scegli (Impostazioni → Agent AI), oppure un'AI che gira sul tuo computer con [Ollama](https://ollama.com), gratis e senza mandare il testo a nessuno (Impostazioni → AI locale). L'AI non scrive mai il tuo testo, e tutto quello che fa viene annotato nel registro del progetto.

## Correggere le bozze

Pannello **Bozze**, in modalità Revisione:

- **Ortografia**: funziona sempre, anche offline e senza AI, con i dizionari di LibreOffice. «Lascia com'è» aggiunge la parola al tuo dizionario personale.
- **Rileggi**: refusi e sviste, con l'AI.
- **Anacronismi**: parole e oggetti che non esistevano nell'anno della storia.
- **Ripetizioni**: parole ripetute e le tue parole tic (le scrivi in Impostazioni → Correttore). Anche questo senza AI.

Ogni segnalazione si accetta o si lascia: niente cambia finché non decidi tu.

## Esportare e pubblicare

**Progetto → Esporta…** prepara il manoscritto in PDF, Word, EPUB, Markdown e, per le sceneggiature, Fountain e Final Draft. Prima di salvare vedi l'anteprima.

**Il libro** prepara l'edizione: impaginazione per la stampa, copertina con dorso e codice a barre ISBN, e i file per Amazon KDP, IngramSpark, Lulu e gli store di ebook. Puoi mandare l'EPUB al Kindle, aggiungerlo a Calibre, o pubblicare un estratto sul tuo blog (WordPress, Ghost) e sui social (Mastodon, Bluesky).

## Su più computer

Metti la cartella del progetto in una cartella sincronizzata (iCloud Drive, Dropbox, Google Drive, Syncthing) e aprila da tutti e due i computer. Nonpaper si accorge delle modifiche fatte sull'altro, ti dice in basso se il progetto è aperto anche lì, e se due modifiche si scontrano tiene entrambe: quella dell'altro diventa una versione della scena.

Dai un nome a ogni computer in **Impostazioni → Collegamenti**.

## I tuoi file

Un progetto è una cartella di file normali: il testo in Markdown, i copioni in Fountain, bacheche e mappe in JSON, foto e PDF così come sono. Puoi aprirli con qualsiasi programma, tenerli dove vuoi, farne il backup come di qualsiasi cartella. Sul Mac, per vederli: tasto destro sul progetto → **Mostra contenuto pacchetto**.

Nonpaper non ha un account e non ha un server: il tuo testo resta sul tuo computer, salvo quando sei tu a mandarlo a un servizio AI che hai scelto.
