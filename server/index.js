'use strict';

const config = require('./config');
const { openDatabase } = require('./db');
const { seedDemoData, seedDemoCouriers, applyDemoSettings } = require('./seed');
const { createApp } = require('./app');

const db = openDatabase(config.DB_PATH);

// Démonstration (SEED_DEMO=1) : restaurants fictifs marqués « démo », pour tester commande et retrait.
if (config.SEED_DEMO) {
  const codeSecret = config.DEMO_CODE_SECRET;
  const seeded = seedDemoData(db, { codeSecret });
  if (seeded.length > 0) {
    console.log(codeSecret
      ? 'Restaurants de démonstration créés. Codes partenaires fixes (aussi visibles dans l’admin) :'
      : 'Restaurants de démonstration créés. Codes partenaires (notez-les, ils ne seront plus affichés) :');
    for (const r of seeded) console.log(`  - ${r.name} : ${r.partner_code}`);
  }
  applyDemoSettings(db, { codeSecret });
  const riders = seedDemoCouriers(db, { codeSecret });
  if (riders.length > 0) {
    console.log(codeSecret
      ? 'Livreurs de démonstration créés. Codes livreur fixes (aussi visibles dans l’admin) :'
      : 'Livreurs de démonstration créés. Codes livreur (notez-les, ils ne seront plus affichés) :');
    for (const c of riders) console.log(`  - ${c.name} (${c.vehicle === 'CAR' ? 'voiture' : 'moto'}) : ${c.courier_code}`);
  }
}

const app = createApp(db, { hideDemo: !config.SEED_DEMO, demoCodeSecret: config.DEMO_CODE_SECRET });
app.locals.startReminders();
app.listen(config.PORT, () => {
  console.log(`Winged Eats démarré sur http://localhost:${config.PORT}`);
  console.log(`  Client      : http://localhost:${config.PORT}/client/`);
  console.log(`  Partenaire  : http://localhost:${config.PORT}/partner/`);
  console.log(`  Livreur     : http://localhost:${config.PORT}/courier/`);
  console.log(`  Admin       : http://localhost:${config.PORT}/admin/`);
});
