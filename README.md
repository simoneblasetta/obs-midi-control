# OBS MIDI Control
<img width="1890" height="988" alt="image" src="https://github.com/user-attachments/assets/e235d70e-0e40-4852-9276-dfb98111d0f5" />

**A multi-device MIDI controller for OBS Studio.** Map MIDI pads, buttons, knobs and faders to OBS scenes, hotkeys, audio controls and source visibility. Configure independent layouts and mappings for multiple controllers, then save and transfer complete profiles.

**Current development version:** `0.1.12`
**Application:** Electron · React · TypeScript · Vite
**OBS integration:** obs-websocket v5
**MIDI integration:** Web MIDI API (Chromium/Electron)

- [English documentation](#english)
- [Documentazione italiana](#documentazione-italiana)
- [Changelog](CHANGELOG.md)

---

# English

## Features

### MIDI mapping

- Map MIDI Note On and Control Change (CC) messages to OBS actions.
- Learn mode detects the MIDI control by pressing a physical pad, button or turning a knob.
- Configure multiple MIDI controllers in one profile. Each controller has its own layout, mappings and optional output-port preference.
- Configured controllers connect automatically when their MIDI input ports are detected. Newly detected controllers can be added from the **Add detected controller** selector.
- The optional LED feedback uses a matching MIDI output port when one is available. The application first reuses a saved output-port ID, then attempts to match the input and output by ID or device name.

### Supported OBS actions

- Switch the active scene.
- Trigger an OBS hotkey by its internal name.
- Toggle mute for an audio input.
- Control audio input volume with a MIDI CC control.
- Show or hide an individual source in a scene.

### Hardware layouts

The application includes 15 starting presets:

- **Akai:** LPD8 MK2, MPK Mini MK3, MPK Mini Plus, APC Mini MK2, APC40 MK2.
- **Novation:** Launchpad Mini MK3, Launchpad X, Launchpad Pro MK3, Launchkey Mini 37 MK4, Launchkey 37 MK4, FLkey Mini.
- **Arturia:** MiniLab 3, BeatStep.
- **Korg:** nanoKONTROL2.
- **Native Instruments:** Maschine Mikro MK3.

A custom layout can be created on a 10-column × 20-row grid. Pads, buttons, knobs, faders and sliders can be arranged and repositioned. Faders and sliders support horizontal or vertical orientation.

![Custom Grid](https://github.com/user-attachments/assets/b15224fe-a257-471f-82cb-a7e11cb3126b)


Presets describe the physical control layout; actual MIDI note and CC numbers can vary with device mode and configuration. Use **Learn** to capture the real MIDI message from the connected hardware.

### Profiles

- Save and load named profiles containing all configured controllers, layouts and mappings.
- The last used saved profile is restored automatically on the next launch.
- Rename and delete profiles.
- Remove one mapping or clear all mappings for a controller while preserving its layout.
- Import and export complete profiles as JSON files.
- Import validation checks the profile structure, MIDI controls, mappings and layout elements. Importing a profile with a duplicate name creates a new name rather than overwriting the existing profile.

### OBS connection settings

<img width="1814" height="580" alt="image" src="https://github.com/user-attachments/assets/22cf153b-0252-492c-8534-0e236e9bb952" />

- Connect to OBS through its WebSocket server.
- The WebSocket address and password are saved when the user connects.
- On Windows, the password is encrypted using Electron `safeStorage`, backed by the operating system's credential-protection mechanism. The password is not written to application logs.
- OBS credentials are restored in the connection form on the next launch. The application does not connect to OBS automatically; press **Connect OBS** when ready.

### Languages

- Complete Italian and English interface modes are provided for the main application workflow.
- The language selector is available in the application header on every page.
- The selected language is saved and restored on the next launch.

## Requirements

### Running the packaged application

- Windows 10 or Windows 11, 64-bit.
- OBS Studio 28 or later, with the OBS WebSocket v5 server enabled.
- A MIDI controller supported by the operating system and exposed as a MIDI input device.
- MIDI output is optional and is only needed for controllers that support LED feedback.

### Developing from source

- Node.js 20 or later (Node.js 22 LTS recommended).
- npm.
- Windows is recommended for producing and testing the Windows portable build.

## Install and run

### Packaged Windows build

1. Download the latest portable `.exe` from the project's GitHub Releases page.
2. Connect the MIDI controller before or after launching the application.
3. Start OBS Studio if you intend to use OBS mappings.
4. Launch **OBS MIDI Control**.
5. Open **OBS Setup**, enter the WebSocket address and password, then connect.
6. In **MIDI Mapping**, add a detected controller to the active profile. Configured devices connect automatically when detected.
7. Create mappings and save the profile.

The first launch may display a Windows SmartScreen warning if the executable is not code-signed. Only run builds obtained from a trusted release source.

### Run from source

Clone the repository and install dependencies:

```bash
git clone https://github.com/simoneblasetta/obs-midi-control.git
cd obs-midi-control
npm ci
npm run dev
```

The development command starts the TypeScript watcher, Vite development server and Electron application.

## Configure OBS Studio

1. Open OBS Studio.
2. Go to **Tools → WebSocket Server Settings**.
3. Enable the WebSocket server.
4. Note the server port (OBS commonly uses `4455`).
5. If authentication is enabled, note the password.
6. In OBS MIDI Control, open **OBS Setup** and enter an address such as:

   `ws://127.0.0.1:4455`

7. Enter the password if authentication is enabled, then select **Connect OBS**.

The application loads the OBS scene list, input list and hotkey list after connecting. Keep OBS running while using mappings that target OBS.

## Configure MIDI controllers

1. Connect the MIDI device.
2. Open **MIDI Mapping**. The application scans available MIDI ports on startup and when the operating system reports a device change.
3. If the device is already part of the active profile, it connects automatically.
4. To configure a new device, choose it from **Add detected controller**.
5. Select the controller in **Active controller** to edit its layout and mappings.
6. Select a layout preset or create a custom layout.
7. Select a control and use **Learn MIDI control**, or click an unassigned layout element and press the corresponding physical control.
8. Choose an OBS action and its target, then save the mapping.
9. Save the profile to preserve the complete configuration.

Multiple configured controllers can remain connected at the same time. Switching the active controller changes the editor selection; it does not disconnect the other devices.

### LED feedback

Enable **LED feedback for mapped pads** to request LED updates for mapped Note On controls. LED support depends on the controller and its MIDI output protocol. The application attempts to find the corresponding output port automatically. If the device exposes different names for its input and output ports, automatic matching may not be possible and LED feedback may be unavailable; MIDI input mapping can still work.

## Profiles and data storage

Profiles and application settings are stored locally in Electron's application `userData` directory. The exact directory depends on the operating system and Electron application name.

The application stores:

- `profiles/` — saved profile JSON files.
- `settings.json` — language preference, last used profile and OBS connection settings. The OBS password is stored as encrypted data when operating-system encryption is available.

Profiles can be exported to JSON to create backups or transfer a setup to another computer. MIDI device IDs may differ between computers; if a transferred controller does not reconnect automatically, connect the device and add or reconfigure it in the destination profile.

## Build

Install dependencies first:

```bash
npm ci
```

Run type checks:

```bash
npm run typecheck
```

Create a production build:

```bash
npm run build
```

Create the Windows x64 portable executable:

```bash
npm run package
```

The compiled application is generated under `dist/`. The Windows portable executable and unpacked packaging output are generated under `release/` by electron-builder. Build and test the portable executable on Windows before publishing a release.

## Project structure

```text
src/
  main/
    AppSettings.ts          # Local settings and encrypted OBS credentials
    index.ts                # Electron main process and IPC handlers
    mapping/                # MIDI-to-OBS mapping engine and types
    obs/                    # OBS WebSocket integration
    profiles/               # Profile persistence, validation and transfer
  preload/
    index.ts                # Secure renderer/main-process bridge
  renderer/
    index.html
    src/
      App.tsx               # Application interface and workflows
      MidiClient.ts         # Web MIDI access, auto-connection and LED output
      controllerLayouts.ts  # Hardware presets and custom layouts
      translations.ts       # Italian and English interface strings
      style.css             # Application styling
```

## Troubleshooting

### The MIDI controller is not listed

- Reconnect the controller and use **Refresh** in MIDI Mapping.
- Confirm that the operating system detects the MIDI device.
- Close other applications that may exclusively hold the MIDI port.
- Check whether the device exposes a MIDI input port. An output-only device cannot receive controller input.

### A configured controller does not auto-connect

- Confirm that the controller is present in the active profile.
- MIDI port IDs can change after driver, USB-port or device changes. If the ID changes, add the newly detected device to the profile and recreate or migrate its mappings as appropriate.
- Check that another application is not blocking the MIDI input.

### OBS does not connect

- Confirm that OBS is running and the WebSocket server is enabled.
- Check the address, port and password in OBS WebSocket Server Settings.
- If OBS is on another computer, use that computer's reachable network address instead of `127.0.0.1`.
- Check firewall rules and network access.

### LED feedback does not work

- Confirm that LED feedback is enabled.
- Confirm that the controller supports the expected MIDI LED protocol.
- Some devices expose different names for MIDI input and output ports, preventing automatic output matching.
- MIDI mapping can continue to work even when LED output is unavailable.

### The previous profile is not restored

- Confirm that the profile was saved and still exists in Profile Settings.
- If the last-used profile was deleted or moved, the application falls back to the default profile.

## Security and privacy

- OBS credentials are stored locally, not sent to a project server.
- The OBS password is encrypted with Electron `safeStorage` when supported by the operating system.
- Profile JSON files are stored locally and may contain device identifiers and mapping configuration. Review exported profiles before sharing them.
- Do not commit personal profile exports, credentials, build artifacts or local settings to the public repository.

## Contributing

Issues and pull requests are welcome. Before opening a pull request:

1. Describe the expected behaviour and the steps to reproduce the issue or feature request.
2. Run `npm ci` and `npm run typecheck`.
3. Run `npm run build`.
4. If the change affects MIDI hardware or OBS integration, include the device model, OBS version and test environment.

## License

OBS MIDI Control is licensed under the [MIT License](LICENSE).

Copyright (c) 2026 simoneblasetta.

---

# Documentazione italiana

## Panoramica

**OBS MIDI Control** è un'applicazione desktop che permette di controllare OBS Studio tramite controller MIDI. È possibile associare pad, pulsanti, manopole e fader alle scene, agli hotkey, ai controlli audio e alla visibilità delle sorgenti di OBS.

L'applicazione supporta più controller contemporaneamente. Ogni periferica mantiene un layout e un insieme di assegnazioni indipendenti, organizzati all'interno di profili trasferibili in formato JSON.

## Funzionalità

### MIDI Mapping

- Associazione di messaggi MIDI Note On e Control Change (CC) alle azioni di OBS.
- Modalità Learn per rilevare il controllo MIDI premendo un pad o un pulsante oppure ruotando una manopola.
- Supporto multi-controller: ogni periferica conserva layout, mapping e preferenza di uscita MIDI indipendenti.
- I controller già configurati si collegano automaticamente quando il relativo ingresso MIDI viene rilevato.
- Le nuove periferiche vengono aggiunte dal selettore **Aggiungi controller rilevato**.
- Il feedback LED opzionale cerca automaticamente un'uscita MIDI corrispondente, riutilizzando prima l'identificativo salvato e poi confrontando identificativo o nome della periferica.

### Azioni OBS supportate

- Cambio della scena attiva.
- Attivazione di un hotkey OBS tramite il suo nome interno.
- Attivazione/disattivazione del mute di un ingresso audio.
- Controllo del volume di un ingresso audio tramite un controllo MIDI CC.
- Visualizzazione o occultamento di una singola sorgente all'interno di una scena.

### Layout hardware

Sono inclusi 15 preset iniziali:

- **Akai:** LPD8 MK2, MPK Mini MK3, MPK Mini Plus, APC Mini MK2, APC40 MK2.
- **Novation:** Launchpad Mini MK3, Launchpad X, Launchpad Pro MK3, Launchkey Mini 37 MK4, Launchkey 37 MK4, FLkey Mini.
- **Arturia:** MiniLab 3, BeatStep.
- **Korg:** nanoKONTROL2.
- **Native Instruments:** Maschine Mikro MK3.

È possibile creare un layout personalizzato su una griglia da 10 colonne × 20 righe, configurando pad, pulsanti, manopole, fader e slider. Fader e slider possono essere orientati orizzontalmente o verticalmente.

I preset rappresentano la disposizione fisica dei controlli: i numeri MIDI effettivi possono variare in base alla modalità e alla configurazione della periferica. Per creare nuove assegnazioni è consigliato utilizzare **Learn**.

### Profili

- Salvataggio e caricamento di profili nominativi con tutti i controller, i layout e i mapping configurati.
- Ripristino automatico all'avvio dell'ultimo profilo salvato e utilizzato.
- Rinomina ed eliminazione dei profili.
- Rimozione di una singola assegnazione o di tutte le assegnazioni di un controller, mantenendone il layout.
- Importazione ed esportazione dei profili completi in formato JSON.
- Validazione dei profili importati. In caso di nome duplicato viene creato un nuovo profilo con nome alternativo, senza sovrascrivere quello esistente.

### Connessione OBS

- Collegamento a OBS tramite WebSocket.
- Salvataggio automatico dell'indirizzo WebSocket e della password quando viene avviata la connessione.
- Su Windows, la password viene cifrata tramite Electron `safeStorage`, utilizzando il meccanismo di protezione delle credenziali del sistema operativo.
- Le credenziali vengono ripristinate nel modulo OBS Setup all'avvio successivo. La connessione a OBS non viene avviata automaticamente: è necessario premere **Collega OBS**.

### Lingue

- Interfaccia disponibile in italiano e inglese.
- Selettore della lingua presente nell'intestazione, accessibile da tutte le pagine.
- La lingua selezionata viene salvata e ripristinata agli avvii successivi.

## Requisiti

### Applicazione portable

- Windows 10 o Windows 11 a 64 bit.
- OBS Studio 28 o successivo, con server OBS WebSocket v5 abilitato.
- Controller MIDI riconosciuto dal sistema operativo ed esposto come dispositivo MIDI input.
- L'uscita MIDI è facoltativa ed è necessaria soltanto per il feedback LED.

### Sviluppo da sorgente

- Node.js 20 o successivo (consigliato Node.js 22 LTS).
- npm.
- Per creare e verificare la versione portable Windows è consigliato utilizzare Windows.

## Installazione e primo avvio

### Versione portable Windows

1. Scaricare il file `.exe` portable dalla sezione GitHub Releases.
2. Collegare il controller MIDI prima o dopo l'avvio.
3. Avviare OBS Studio se si desidera utilizzare le assegnazioni OBS.
4. Avviare **OBS MIDI Control**.
5. Aprire **OBS Setup**, inserire indirizzo e password WebSocket e collegarsi.
6. In **MIDI Mapping**, aggiungere al profilo il controller rilevato. Le periferiche già configurate si collegheranno automaticamente.
7. Creare le assegnazioni e salvare il profilo.

La prima esecuzione potrebbe mostrare un avviso di Windows SmartScreen se il file non è firmato digitalmente. Eseguire esclusivamente versioni provenienti da una fonte attendibile.

### Avvio da sorgente

Clonare il repository e installare le dipendenze:

```bash
git clone https://github.com/simoneblasetta/obs-midi-control.git
cd obs-midi-control
npm ci
npm run dev
```

Il comando di sviluppo avvia il watcher TypeScript, il server Vite e l'applicazione Electron.

## Configurazione di OBS Studio

1. Aprire OBS Studio.
2. Accedere a **Strumenti → Impostazioni WebSocket del server**.
3. Abilitare il server WebSocket.
4. Annotare la porta (OBS utilizza comunemente `4455`).
5. Se l'autenticazione è attiva, annotare la password.
6. In OBS MIDI Control aprire **OBS Setup** e inserire un indirizzo come:

   `ws://127.0.0.1:4455`

7. Inserire la password, se richiesta, e premere **Collega OBS**.

Dopo il collegamento vengono caricati l'elenco delle scene, degli ingressi e degli hotkey di OBS. OBS deve rimanere in esecuzione mentre si utilizzano mapping che lo controllano.

## Configurazione dei controller MIDI

1. Collegare la periferica MIDI.
2. Aprire **MIDI Mapping**. L'applicazione rileva le porte MIDI all'avvio e quando il sistema operativo segnala una variazione dei dispositivi.
3. Se la periferica è già presente nel profilo attivo, il collegamento viene effettuato automaticamente.
4. Per configurare una nuova periferica, selezionarla da **Aggiungi controller rilevato**.
5. Selezionare la periferica in **Controller attivo** per modificarne layout e assegnazioni.
6. Scegliere un preset oppure creare un layout personalizzato.
7. Selezionare un controllo e utilizzare **Learn MIDI control**, oppure cliccare un elemento non assegnato del layout e premere il corrispondente controllo fisico.
8. Scegliere l'azione OBS e la relativa destinazione, quindi salvare l'assegnazione.
9. Salvare il profilo per conservare la configurazione completa.

Più controller configurati possono rimanere collegati contemporaneamente. Cambiare il controller attivo modifica la selezione dell'editor, ma non scollega le altre periferiche.

### Feedback LED

Attivare **Feedback LED per i pad mappati** per inviare aggiornamenti LED ai controlli Note On associati a un mapping. Il supporto dipende dalla periferica e dal suo protocollo MIDI LED. L'applicazione cerca automaticamente la relativa uscita MIDI. Se ingresso e uscita espongono nomi differenti, l'associazione automatica potrebbe non riuscire: in questo caso il feedback LED può non essere disponibile, mentre il mapping MIDI in ingresso continua a funzionare.

## Profili e archiviazione dei dati

Profili e impostazioni vengono salvati localmente nella directory `userData` di Electron. Il percorso esatto dipende dal sistema operativo e dal nome dell'applicazione Electron.

L'applicazione conserva:

- `profiles/` — file JSON dei profili salvati.
- `settings.json` — lingua, ultimo profilo utilizzato e impostazioni della connessione OBS. La password OBS viene conservata come dato cifrato quando è disponibile la protezione del sistema operativo.

I profili possono essere esportati in JSON per creare copie di backup o trasferire una configurazione su un altro computer. Gli identificativi MIDI possono cambiare da un computer all'altro: se un controller trasferito non si collega automaticamente, collegarlo e aggiungerlo o riconfigurarlo nel profilo di destinazione.

## Build

Installare prima le dipendenze:

```bash
npm ci
```

Eseguire i controlli TypeScript:

```bash
npm run typecheck
```

Creare la build di produzione:

```bash
npm run build
```

Creare l'eseguibile portable Windows x64:

```bash
npm run package
```

L’applicazione compilata viene generata in `dist/`. L’eseguibile portable Windows e l’output di packaging vengono generati in `release/` da electron-builder. Prima di pubblicare una release, generare e verificare l'eseguibile su Windows.

## Struttura del progetto

```text
src/
  main/
    AppSettings.ts          # Impostazioni locali e credenziali OBS cifrate
    index.ts                # Processo principale Electron e handler IPC
    mapping/                # Motore di mapping MIDI-OBS e tipi
    obs/                    # Integrazione OBS WebSocket
    profiles/               # Persistenza, validazione e trasferimento profili
  preload/
    index.ts                # Bridge sicuro tra renderer e processo principale
  renderer/
    index.html
    src/
      App.tsx               # Interfaccia e flussi applicativi
      MidiClient.ts         # Web MIDI, connessione automatica e LED
      controllerLayouts.ts  # Preset hardware e layout personalizzati
      translations.ts       # Stringhe italiane e inglesi
      style.css             # Stili dell'applicazione
```

## Risoluzione dei problemi

### Il controller MIDI non compare

- Ricollegare la periferica e utilizzare **Rileva** in MIDI Mapping.
- Verificare che il sistema operativo riconosca il dispositivo.
- Chiudere eventuali applicazioni che potrebbero occupare in esclusiva la porta MIDI.
- Verificare che la periferica esponga una porta MIDI input. Un dispositivo con sola uscita non può inviare controlli all'applicazione.

### Un controller configurato non si collega automaticamente

- Verificare che il controller sia presente nel profilo attivo.
- Gli identificativi delle porte MIDI possono cambiare dopo modifiche a driver, porte USB o periferiche. Se l'identificativo cambia, aggiungere il dispositivo rilevato al profilo e ricreare o migrare le assegnazioni secondo necessità.
- Verificare che un'altra applicazione non stia bloccando l'ingresso MIDI.

### OBS non si collega

- Verificare che OBS sia in esecuzione e che il server WebSocket sia abilitato.
- Controllare indirizzo, porta e password nelle impostazioni del server WebSocket di OBS.
- Se OBS si trova su un altro computer, utilizzare il relativo indirizzo di rete invece di `127.0.0.1`.
- Verificare firewall e connettività di rete.

### Il feedback LED non funziona

- Verificare che il feedback LED sia abilitato.
- Verificare che il controller supporti il protocollo LED MIDI previsto.
- Alcune periferiche espongono nomi diversi per ingresso e uscita MIDI, impedendo l'associazione automatica dell'uscita.
- Il mapping MIDI può continuare a funzionare anche quando l'uscita LED non è disponibile.

### Il profilo precedente non viene ripristinato

- Verificare che il profilo sia stato salvato e sia ancora presente in Profile Settings.
- Se l'ultimo profilo utilizzato è stato eliminato o spostato, l'applicazione carica il profilo predefinito.

## Sicurezza e privacy

- Le credenziali OBS vengono salvate localmente e non sono inviate a un server del progetto.
- La password OBS viene cifrata tramite Electron `safeStorage` quando il sistema operativo supporta la funzionalità.
- I profili JSON sono locali e possono contenere identificativi dei dispositivi e configurazioni dei mapping. Controllare i file esportati prima di condividerli.
- Non caricare nel repository pubblico profili personali, credenziali, artefatti di build o impostazioni locali.

## Contributi

Issue e pull request sono benvenute. Prima di aprire una pull request:

1. Descrivere il comportamento atteso e i passaggi per riprodurre il problema o la funzionalità richiesta.
2. Eseguire `npm ci` e `npm run typecheck`.
3. Eseguire `npm run build`.
4. Per modifiche all'integrazione MIDI o OBS, indicare modello della periferica, versione di OBS e ambiente di test.

## Licenza

OBS MIDI Control è distribuito con licenza [MIT](LICENSE).

Copyright (c) 2026 simoneblasetta.
