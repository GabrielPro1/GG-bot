# GG-bot

Bot Discord basato su [discord.js](https://discord.js.org/), con dashboard web, database SQLite e funzionalità AI opzionali tramite Google Gemini.

Questa guida descrive l'installazione e la configurazione su **Windows 10/11**, utilizzando il branch `discord` del repository.

---

## 1. Requisiti

Prima di iniziare, assicurati di avere:

- Windows 10 o Windows 11 a 64 bit.
- [Git for Windows](https://git-scm.com/download/win).
- [Node.js 24 LTS](https://nodejs.org/), comprensivo di npm.
- Una connessione Internet.

### Strumenti aggiuntivi per la compilazione

Il progetto utilizza `better-sqlite3`, un modulo Node.js che include codice nativo.

Se npm non trova un binario precompilato compatibile e deve compilare il modulo, su Windows sono necessari:

- Python 3.
- Visual Studio Build Tools.
- Carico di lavoro **Desktop development with C++**, comprensivo di MSVC e Windows SDK.

Questi strumenti possono essere scaricati dai siti ufficiali:

- [Python](https://www.python.org/downloads/)
- [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/)

Non è necessario installare l'intero ambiente Visual Studio: sono sufficienti i Build Tools con il carico di lavoro C++.

---

## 2. Clonare il repository

Apri PowerShell e spostati nella cartella in cui desideri installare il bot.

Per esempio:

```powershell
cd C:\HomeServer
```

Clona esclusivamente il branch Discord:

```powershell
git clone --branch discord --single-branch https://github.com/GabrielPro1/GG-bot.git GG-bot
```

Entra nella cartella del progetto:

```powershell
cd GG-bot
```

Verifica di essere sul branch corretto:

```powershell
git branch --show-current
```

Il risultato atteso è:

```text
discord
```

---

## 3. Installare le dipendenze

Dalla cartella principale del progetto esegui:

```powershell
npm install
```

Se utilizzi PowerShell e il comando `npm` non viene riconosciuto, puoi utilizzare direttamente:

```powershell
npm.cmd install
```

Attendi il completamento dell'installazione.

Per controllare le dipendenze installate:

```powershell
npm.cmd ls --depth=0
```

Se durante l'installazione compare un errore relativo a `better-sqlite3`, verifica che Python e i Visual Studio C++ Build Tools siano installati correttamente.

Puoi controllare Python con:

```powershell
python --version
```

Per verificare i compilatori, apri **Developer PowerShell for Visual Studio** ed esegui:

```powershell
cl
msbuild -version
```

Dopo aver installato gli strumenti mancanti, ripeti `npm install`.

---

## 4. Configurazione del file .env

Nella cartella principale del progetto è presente il file `.env.example`.

Crea una copia chiamata `.env`:

```powershell
Copy-Item .env.example .env
```

Apri il file con Blocco note:

```powershell
notepad .env
```

Il file contiene le variabili di configurazione del bot.

### Variabili principali

#### Discord

```env
DISCORD_BOT_TOKEN=
DISCORD_GUILD_ID=
```

Inserisci il token del bot Discord (ottenibile dal [Discord Developer Portal](https://discord.com/developers/applications)). Il bot richiede gli intent **Message Content**, **Guild Messages** e **Direct Messages** abilitati nel portale.

`DISCORD_GUILD_ID` è opzionale: se imposti l'ID del tuo server, i comandi slash appariranno immediatamente nella tendina `/` su quel server. Se lo lasci vuoto, i comandi sono globali e possono impiegare fino a un'ora per apparire.

##### Invitare il bot al server

Perché i comandi slash `/` compaiano nella tendina, devi invitare il bot con lo scope `applications.commands`:

```text
https://discord.com/oauth2/authorize?client_id=ID_DEL_BOT&permissions=314880&scope=bot%20applications.commands
```

Sostituisci `ID_DEL_BOT` con l'ID applicazione dal Developer Portal. I permessi consigliati: invia messaggi, leggi cronologia, usa comandi slash, embed, allegati.

#### Proprietari

```env
BOT_OWNERS=
```

Inserisci gli ID utente Discord degli owner, separati da virgola.

Esempio:

```env
BOT_OWNERS=123456789012345678,987654321098765432
```

#### Dashboard web

```env
DASHBOARD_PASSWORD=INSERISCI_UNA_PASSWORD_SICURA
DASHBOARD_PORT=3000
DASHBOARD_HOST=127.0.0.1
```

La password è obbligatoria: senza `DASHBOARD_PASSWORD` la dashboard non viene avviata.

Configurazione predefinita:

- Porta: `3000`.
- Host: `127.0.0.1`.
- Accesso: solo dal computer su cui gira il bot.

Per consentire l'accesso alla dashboard dalla rete locale, modifica l'host:

```env
DASHBOARD_PASSWORD=INSERISCI_UNA_PASSWORD_SICURA
DASHBOARD_HOST=0.0.0.0
```

Per compatibilità, se `DASHBOARD_PASSWORD` è vuota viene usata `DASHBOARD_TOKEN`.

Non esporre direttamente la dashboard su Internet. Per l'accesso remoto utilizza una soluzione sicura, ad esempio una VPN.

#### Google Gemini (AI)

```env
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.1-flash-lite
```

La chiave API è facoltativa.

Se non viene inserita, il bot continua a funzionare, ma le funzionalità AI che dipendono da Gemini rimangono disattivate.

#### Livello dei log Discord

```env
DISCORD_LOG_LEVEL=silent
```

Imposta il livello di verbosità dei log (se supportato dalla configurazione). Il valore predefinito è `silent`.

### Altre impostazioni

**Importante:** non condividere il file `.env` e non caricarlo su GitHub. Contiene token e informazioni private.

---

## 5. Avviare il bot

Dalla cartella principale del progetto esegui:

```powershell
npm start
```

In alternativa, su PowerShell:

```powershell
npm.cmd start
```

Durante l'avvio:

1. Il bot inizializza il database SQLite.
2. Viene avviata la dashboard web.
3. Il bot si connette a Discord usando `DISCORD_BOT_TOKEN`.

Al termine della connessione, il bot dovrebbe mostrare:

```text
Discord connesso come <nome-bot>#<tag>
```

Assicurati che il bot sia stato invitato nel tuo server Discord con i permessi necessari (lettura/invio messaggi, lettura cronologia messaggi).

---

## 6. Dashboard web

La dashboard è disponibile, per impostazione predefinita, all'indirizzo:

```text
http://127.0.0.1:3000
```

Mostra informazioni come:

- Stato della connessione Discord.
- Tempo di attività del bot.
- Numero di comandi.
- Giocatori e identità registrate.
- Utilizzo della RAM.
- Utilizzo del disco.
- Dimensione del database.
- Informazioni sul sistema.

Alla schermata di accesso dovrai inserire la password configurata in `DASHBOARD_PASSWORD` per visualizzare le statistiche.

---

## 7. Comandi disponibili

Il progetto mette a disposizione questi script npm:

| Comando | Descrizione |
|---|---|
| `npm start` | Avvia il bot |
| `npm run dev` | Avvia il bot in modalità sviluppo, con riavvio automatico al modificarsi dei file |
| `npm test` | Esegue i test automatici |

Su PowerShell, se necessario, utilizza `npm.cmd`:

```powershell
npm.cmd start
npm.cmd run dev
npm.cmd test
```

Per arrestare il bot, premi:

```text
CTRL + C
```

---

## 8. File e dati importanti

Durante l'esecuzione il bot crea e utilizza alcune cartelle:

| Cartella | Contenuto |
|---|---|
| `data/` | Database SQLite e dati persistenti |
| `node_modules/` | Dipendenze Node.js |
| `logs/` | Eventuali file di log |

Il database principale si trova in:

```text
data/gg-bot.db
```

La cartella `data/` contiene informazioni importanti e deve essere inclusa nei backup.

**Non condividere né pubblicare queste cartelle.**

---

## 9. Aggiornare il bot

Prima di aggiornare il progetto:

1. Arresta il bot.
2. Effettua un backup della cartella `data/`.
3. Apri PowerShell nella cartella del progetto.

Per aggiornare il branch Discord:

```powershell
git pull origin discord
```

Aggiorna le dipendenze:

```powershell
npm install
```

Esegui i test:

```powershell
npm test
```

Se i test terminano correttamente, puoi riavviare il bot:

```powershell
npm start
```

Se hai apportato modifiche personali ai file del progetto, verifica prima eventuali conflitti Git prima di eseguire il pull.

---

## 10. Sicurezza

Alcune precauzioni importanti:

- Non pubblicare la cartella `data/`.
- Non caricare il file `.env` su GitHub.
- Non condividere il token Discord o le chiavi API Gemini.
- Non esporre la dashboard direttamente su Internet.
- Mantieni aggiornati Node.js e le dipendenze.

Il repository include un `.gitignore` che esclude già file e cartelle sensibili, tra cui `.env`, `data/` e `node_modules/`.

Prima di ogni aggiornamento importante, esegui un backup dei dati.

---

## 11. Test automatici

Per verificare il corretto funzionamento dei test del progetto:

```powershell
npm test
```

Il comando esegue i test presenti nella cartella `tests/`.

---

## 12. Supporto

Per segnalare problemi, bug o richiedere miglioramenti, utilizza la sezione Issues del repository:

[GitHub Issues – GG-bot](https://github.com/GabrielPro1/GG-bot/issues)

---

**GG-bot – Windows branch**
