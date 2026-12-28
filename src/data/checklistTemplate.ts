import type { ChecklistSectionDef, ShiftType } from '../types';

export const SHIFT_OPTIONS: { value: ShiftType; label: string; window: string }[] = [
  { value: 'Morning', label: 'Morning', window: '06:00 – 14:00' },
  { value: 'Afternoon', label: 'Afternoon', window: '14:00 – 22:00' },
  { value: 'Night', label: 'Night', window: '22:00 – 06:00' },
];

export const DOCUMENT_META = {
  eyebrow: 'DATA CENTER / DAILY INSPECTION',
  revision: 'REV. 05',
  controlRecord: 'Controlled site record | Main DC Rev. 01',
  title: 'Main Data Center – Daily Inspection Checklist with Level 1 Troubleshooting',
  subtitle: 'Electrical supply, generator selection and standby generation',
  dangerBanner:
    'DANGER — HIGH-RISK ELECTRICAL SWITCHING: Do not operate the 1600 A ACB, any 1200 A MCCB, automatic ATS controls, manual changeover, generator selector, UPS breakers or downstream MCBs (including opening, closing, resetting or changing mode) without prior explicit authorization from the Electrical Head. Visual checks only until authorized. This applies to routine work, generator rotation, faults and emergencies. Only trained personnel may perform approved switching.',
};

export const CHECKLIST_SECTIONS: ChecklistSectionDef[] = [
  {
    id: 'sec-1',
    number: '1',
    title: 'Utility supply & main electrical distribution',
    groupTitle: 'Electrical supply, generator selection and standby generation',
    items: [
      { id: '1.1', label: '500 kVA transformer – displayed voltage, load, temperature / abnormal indications' },
      { id: '1.2', label: 'Tap changer AVR – input / output voltage, operating status, alarms and abnormal indications' },
      { id: '1.3', label: '1600 A ACB – visible condition, status indication, trip / alarm flags; visual check only' },
      { id: '1.4', label: 'Utility feeder MCCB – 1200 A branch to automatic ATS; status and visible condition only' },
      { id: '1.5', label: 'Utility feeder MCCB – 1200 A branch to manual changeover; status and visible condition only' },
      { id: '1.6', label: 'Automatic ATS – selected source, Auto mode, status indication and alarms; default operating path' },
      { id: '1.7', label: 'Manual changeover – selected position / interlock indication; emergency alternate path; visual check only' },
      { id: '1.8', label: 'Common outgoing 1200 A MCCB – status and visible condition at termination before DC feeder' },
      { id: '1.9', label: 'Generator selector – selected generator and position before supply is fed to ATS / manual changeover' },
      { id: '1.10', label: 'Main electrical panels and cable route – abnormal heat, smell, sound, damage, water ingress and access' },
    ],
  },
  {
    id: 'sec-2',
    number: '2',
    title: 'Standby generators – 2 × 320 kVA',
    items: [
      { id: '2.1', label: 'DG-A – 320 kVA generator: controller mode, availability, warnings and faults' },
      { id: '2.2', label: 'DG-A – fuel level (litres or %); arrange refill if below site minimum' },
      { id: '2.3', label: 'DG-A – coolant level (cold engine), oil level and visible leaks' },
      { id: '2.4', label: 'DG-A – battery / charger indication and coolant / oil alarms' },
      { id: '2.5', label: 'DG-A – hour meter; record running hours and operation' },
      { id: '2.6', label: 'DG-B – 320 kVA generator: controller mode, availability, warnings and faults' },
      { id: '2.7', label: 'DG-B – fuel level (litres or %); arrange refill if below site minimum' },
      { id: '2.8', label: 'DG-B – coolant level (cold engine), oil level and visible leaks' },
      { id: '2.9', label: 'DG-B – battery / charger indication and coolant / oil alarms' },
      { id: '2.10', label: 'DG-B – hour meter; record running hours and operation' },
      { id: '2.11', label: 'Generator room – ventilation, exhaust area, fuel/oil leakage, housekeeping and access' },
      { id: '2.12', label: 'Record generator running hours and fuel level; note any test run or actual operation' },
    ],
  },
  {
    id: 'sec-2a',
    number: '2A',
    title: 'Diesel storage tank',
    groupTitle: 'Generator fuel, selection & rotation',
    items: [
      { id: '2a.1', label: 'Record tank fuel level (litres or %); compare with approved minimum reserve and arrange refill if low.' },
      { id: '2a.2', label: 'Record fuel received / transferred, stock balance and refill request; keep area clear of ignition sources.' },
    ],
  },
  {
    id: 'sec-2b',
    number: '2B',
    title: 'Generator selection & 15-day rotation',
    warningNote:
      'Never parallel generators. All changeovers require prior explicit Electrical Head authorization and approved switching SOP/interlocks.',
    items: [
      { id: '2b.1', label: 'Verify generator selector position and selected generator (DG-A / DG-B); confirm only one generator is selected.' },
      { id: '2b.2', label: 'Confirm non-selected generator is available and ready; check alarms and controller indications on both units.' },
      { id: '2b.3', label: 'Verify selected generator supply path to ATS / manual changeover; visual checks only.' },
      { id: '2b.4', label: 'Check rotation due date; obtain Electrical Head authorization before changing generator selection.' },
      { id: '2b.5', label: 'If selected DG fails, notify the Electrical Head / Operation Head immediately; do not change selector or transfer supply without approval.' },
      { id: '2b.6', label: 'After authorized transfer, verify selected DG, voltage, frequency and load supply; record outcome.' },
    ],
  },
  {
    id: 'sec-2c',
    number: '2C',
    title: 'Generator servicing verification',
    groupTitle: 'Generator service & UPS',
    items: [
      { id: '2c.1', label: 'DG-A – confirm last service date / hours and next due date / hours.' },
      { id: '2c.2', label: 'DG-B – confirm last service date / hours and next due date / hours.' },
      { id: '2c.3', label: 'Arrange authorized servicing when due or overdue; verify completion and record job reference.' },
    ],
  },
  {
    id: 'sec-3',
    number: '3',
    title: 'UPS system and incoming supply distribution',
    note: 'Distribution path: UPS A output → Sub UPS DB A → MCB DB A and MCB DB D → assigned rack circuits / PDU A. UPS B output → Sub UPS DB B → MCB DB B → assigned rack circuits / PDU B. PDU A is on the left side of the racks; PDU B is on the right side. Confirm actual feeder labels at site.',
    items: [
      { id: '3.1', label: 'Sub DB A – incoming supply status and visible condition; supplies UPS A and AC DB A' },
      { id: '3.2', label: 'Sub DB B – incoming supply status and visible condition; supplies UPS B and AC DB B' },
      { id: '3.3', label: 'UPS A – operating mode, input / output voltage and frequency, load and active alarms' },
      { id: '3.4', label: 'UPS B – operating mode, input / output voltage and frequency, load and active alarms' },
      { id: '3.5', label: 'UPS A battery bank – displayed condition, battery status, visible swelling / leakage / abnormal smell' },
      { id: '3.6', label: 'UPS B battery bank – displayed condition, battery status, visible swelling / leakage / abnormal smell' },
      { id: '3.7', label: 'AC DB A / AC DB B – incoming supply indication, breaker status and visible abnormalities (visual only)' },
      { id: '3.8', label: 'UPS room / electrical room – temperature, ventilation, cleanliness and water ingress' },
    ],
  },
  {
    id: 'sec-4',
    number: '4',
    title: 'UPS output distribution & rack power',
    items: [
      { id: '4.1', label: 'UPS A output – Sub UPS DB A: incoming supply, meter readings, alarms and visible condition' },
      { id: '4.2', label: 'Sub UPS DB A – outgoing feeders to MCB DB A and MCB DB D: status and load indication' },
      { id: '4.3', label: 'UPS B output – Sub UPS DB B: incoming supply, meter readings, alarms and visible condition' },
      { id: '4.4', label: 'Sub UPS DB B – outgoing feeder to MCB DB B: status and load indication' },
      { id: '4.5', label: 'MCB DB A – outgoing rack circuits / PDU A supply; breaker status and load indication (visual only)' },
      { id: '4.6', label: 'MCB DB D – outgoing rack circuits / PDU A supply, where assigned; verify circuit labels and load' },
      { id: '4.7', label: 'MCB DB B – outgoing rack circuits / PDU B supply; breaker status and load indication (visual only)' },
      { id: '4.8', label: 'Rack PDU A – LEFT side: power indicators, load / alarms and visible cable condition' },
      { id: '4.9', label: 'Rack PDU B – RIGHT side: power indicators, load / alarms and visible cable condition' },
      { id: '4.10', label: 'Check for overloaded circuits, abnormal heat or damaged cables; do not touch exposed / live parts' },
    ],
  },
  {
    id: 'sec-5',
    number: '5',
    title: 'Water-cooled AC & environmental monitoring',
    groupTitle: 'Cooling, water & earthing',
    items: [
      { id: '5.1', label: 'Precision AC units – running / standby status, setpoint and active alarms' },
      { id: '5.2', label: 'Room temperature and relative humidity – record readings' },
      { id: '5.3', label: 'Airflow paths – no blocked vents or obstructions' },
      { id: '5.4', label: 'Water leakage / condensation – floor, ceiling and under AC units' },
      { id: '5.5', label: 'Cooling equipment room – cleanliness and ventilation' },
      { id: '5.6', label: 'AC water filter / strainer – check blockage, dirt and pressure drop if indicated; arrange cleaning or replacement' },
      { id: '5.7', label: 'AC output water plate – inspect for scaling, dirt, blockage or leakage; arrange cleaning as required' },
      { id: '5.8', label: 'AC air filters – inspect for dust, clogging or damage; replace dirty or damaged filters per SOP' },
      { id: '5.9', label: 'AC outlet / return water flow – verify continuous flow and compare with approved operating range; record flow if metered' },
      { id: '5.10', label: 'Cooling water pumps – running / standby status, alarms, leaks and abnormal noise' },
    ],
  },
  {
    id: 'sec-5a',
    number: '5A',
    title: 'Underground & overhead water tanks',
    items: [
      { id: '5a.1', label: 'Underground tank – water level, visible cleanliness, sediment, algae or contamination; check cover and leakage' },
      { id: '5a.2', label: 'Overhead tank – water level, visible cleanliness, sediment, algae or contamination; check cover and leakage' },
      { id: '5a.3', label: 'Confirm clean water supply to AC; check supply continuity and visible pipe / valve condition. Escalate contamination.' },
    ],
  },
  {
    id: 'sec-5b',
    number: '5B',
    title: 'Earthing system',
    items: [
      { id: '5b.1', label: 'Earth pits – inspect accessible pit condition, cover and soil moisture; record pit IDs and dry pits' },
      { id: '5b.2', label: 'Water dry pits only where permitted by earthing design and site SOP; record pit IDs and action' },
      { id: '5b.3', label: 'Visible earth conductors / connections – corrosion, damage or looseness (visual only); report defects' },
    ],
  },
  {
    id: 'sec-6',
    number: '6',
    title: 'NOVEC / clean-agent fire suppression',
    groupTitle: 'Fire protection & daily readings',
    items: [
      { id: '6.1', label: 'Fire suppression control panel – normal status, fault and supervisory indications' },
      { id: '6.2', label: 'Agent cylinder pressure gauge / weight indicator – within manufacturer-marked range (visual check only)' },
      { id: '6.3', label: 'Manual release and abort stations – accessible, clearly labelled and unobstructed' },
      { id: '6.4', label: 'Discharge nozzles and pipework – visible condition and no obstruction' },
      { id: '6.5', label: 'Room doors, warning signs and pressure-relief vent – unobstructed / normal condition' },
      { id: '6.6', label: 'Fire detection devices and alarm sounders – no fault indication; do not initiate a discharge test' },
      { id: '6.7', label: 'Record any isolation, maintenance or fault; immediately notify the responsible fire-system technician' },
    ],
  },
  {
    id: 'sec-7',
    number: '7',
    title: 'Physical security & housekeeping',
    items: [
      { id: '7.1', label: 'Access control, door locks and CCTV – normal status' },
      { id: '7.2', label: 'DC floor and electrical rooms – clean, dry and free of unnecessary storage' },
      { id: '7.3', label: 'No combustible materials or water stored near electrical equipment' },
      { id: '7.4', label: 'Emergency exits and access routes – clear and accessible' },
    ],
  },
];

export const ALL_CHECKLIST_ITEMS = CHECKLIST_SECTIONS.flatMap((section) =>
  section.items.map((item) => ({ ...item, sectionId: section.id, sectionNumber: section.number, sectionTitle: section.title }))
);

export const DAILY_READINGS_FIELDS: { id: string; label: string; placeholder: string }[] = [
  { id: 'transformerAvr', label: 'Transformer / AVR output', placeholder: 'e.g. 415 V / 412 V' },
  { id: 'dgaFuelHours', label: 'DG-A fuel / running hours', placeholder: 'e.g. 82% / 142.5 hrs' },
  { id: 'dgbFuelHours', label: 'DG-B fuel / running hours', placeholder: 'e.g. 90% / 128.0 hrs' },
  { id: 'upsALoadBattery', label: 'UPS A load / battery status', placeholder: 'e.g. 44% / 100% Float' },
  { id: 'upsBLoadBattery', label: 'UPS B load / battery status', placeholder: 'e.g. 41% / 100% Float' },
  { id: 'subDbStatus', label: 'Sub DB A / Sub DB B status', placeholder: 'e.g. ON / ON' },
  { id: 'atsSourceMode', label: 'ATS source / mode', placeholder: 'e.g. Utility / Auto' },
  { id: 'genSelectorPos', label: 'Generator selector position', placeholder: 'e.g. DG-A' },
  { id: 'acDbStatus', label: 'AC DB A / AC DB B status', placeholder: 'e.g. Normal / Normal' },
  { id: 'subUpsDbStatus', label: 'Sub UPS DB A / B status', placeholder: 'e.g. Normal / Normal' },
  { id: 'mcbDbLoad', label: 'MCB DB A / B / D load', placeholder: 'e.g. 48 A / 45 A / 12 A' },
  { id: 'pduLoad', label: 'PDU A (left) / PDU B (right)', placeholder: 'e.g. 22 A / 20 A' },
  { id: 'dcTemperature', label: 'DC temperature', placeholder: 'e.g. 21.5 °C' },
  { id: 'relativeHumidity', label: 'Relative humidity', placeholder: 'e.g. 48 %RH' },
  { id: 'firePanelStatus', label: 'Fire panel status', placeholder: 'e.g. Normal / No Fault' },
  { id: 'dieselTankLevel', label: 'Diesel storage tank level', placeholder: 'e.g. 1,450 L (72%)' },
];

export const SAFETY_RULES: string[] = [
  'DANGER — HIGH-RISK ELECTRICAL SWITCHING: Do not operate the 1600 A ACB, any 1200 A MCCB, automatic ATS controls, manual changeover, generator selector, UPS breakers or downstream MCBs (including opening, closing, resetting or changing mode) without prior explicit authorization from the Electrical Head. Visual checks only until authorized. This applies to routine work, generator rotation, faults and emergencies. Only trained personnel may perform approved switching.',
  'Do not operate or test clean-agent release circuits or initiate a discharge test. Fire-system testing is for authorized personnel only.',
  'Immediately notify the Electrical Head / Operation Head of smoke, burning smell, sparking, water ingress, abnormal heat, repeated alarms, UPS on battery, utility failure, generator fault, cooling failure or fire-system fault. Follow emergency procedures.',
  'Do not reset, silence or acknowledge critical alarms without recording and authorized escalation. Record actual readings and attach photographs where permitted. Confirm installed clean-agent type from system documentation.',
  'Check coolant only with engine stopped and cold; never open a hot pressurized cap. Follow approved isolation procedures for filters, water plates and generator servicing.',
  'Do not enter tanks or earth pits. Inspect from safe access points; avoid water near electrical equipment. Earth pit watering is design-dependent and does not replace periodic earth resistance testing.',
  'Use approved site and manufacturer limits for flow, water quality, fuel reserve and service intervals. Mark unavailable readings N/A with reason; escalate abnormalities.',
  'Fuel handling: no smoking or ignition sources; use approved spill response and fuel transfer procedures. Do not open or enter the storage tank for routine inspection.',
];

export const SAFETY_STOP_NOTICE =
  'STOP: All ACB, MCCB, ATS, manual changeover, generator selector, UPS and downstream breaker operations require prior explicit Electrical Head authorization. No routine or emergency exception.';

export interface TroubleshootingRow {
  fault: string;
  action: string;
  escalate: string;
}

export const TROUBLESHOOTING_POWER: TroubleshootingRow[] = [
  {
    fault: 'Utility failure / ATS abnormal',
    action: 'Record utility availability, transformer / AVR readings, ATS source and mode, generator selector position and UPS indications. Visual checks only.',
    escalate: 'Immediately notify the Electrical Head / Operation Head. Automatic ATS is the normal path; do not operate manual changeover or selector without explicit authorization.',
  },
  {
    fault: 'Voltage abnormal / AVR alarm / ACB or MCCB trip',
    action: 'Record displayed voltage, load, alarm / trip indication and affected supply. Do not operate or reset ACB / MCCBs.',
    escalate: 'Escalate promptly to the Electrical Head; immediately if critical supply is affected, or heat / burning smell is observed.',
  },
  {
    fault: 'Selected DG fails to start / trips',
    action: 'Record DG alarm, fuel, battery / charger status and standby DG readiness. Do not operate generator selector or transfer supply.',
    escalate: 'Notify the Electrical Head / Operation Head immediately. Transfer only after explicit authorization and under approved switching SOP. Never parallel generators.',
  },
  {
    fault: 'Low diesel / storage tank low',
    action: 'Record both DG and storage tank levels; request replenishment. Authorized fuel transfer only under approved procedure.',
    escalate: 'Verify reserve restored; escalate if below minimum or supply threatened.',
  },
  {
    fault: 'Coolant / oil low or high temperature',
    action: 'Read alarm; check levels only when stopped and cold as permitted. Arrange approved replenishment by trained staff.',
    escalate: 'Immediately report active DG fault to the Electrical Head / Operation Head; do not run with unsafe levels or open hot cap.',
  },
  {
    fault: 'Generator rotation / selector change due',
    action: 'Check rotation schedule, generator running hours and service status. Record request for authorized selector change.',
    escalate: 'Electrical Head approval is mandatory before generator selection or any supply transfer, verify source, voltage and frequency after authorized work.',
  },
  {
    fault: 'UPS / Sub UPS DB / MCB DB / PDU alarm or overload',
    action: 'Record UPS mode, load, battery runtime, affected Sub UPS DB / MCB DB / rack / PDU and room cooling. Do not reset or switch breakers.',
    escalate: 'Escalate critical load risk, unexpected bypass or loss of redundancy immediately. No switching / reset without Electrical Head approval.',
  },
];

export const TROUBLESHOOTING_COOLING: TroubleshootingRow[] = [
  {
    fault: 'AC alarm / high room temperature',
    action: 'Record unit ID, alarm, temperature and setpoint. Check standby availability, airflow and water supply indicators.',
    escalate: 'Notify the Electrical Head / Operation Head immediately for cooling failure or critical temperature; verify temperature trend and unit status.',
  },
  {
    fault: 'Dirty air filter',
    action: 'Inspect accessible filter; trained staff replace with approved spare after safe isolation.',
    escalate: 'Verify correct fit, airflow and alarm status; escalate if unresolved.',
  },
  {
    fault: 'Water filter / output water plate dirty',
    action: 'Check accessible indicators, visible fouling and flow. Arrange authorized isolated cleaning or replacement; do not dismantle pressurized equipment.',
    escalate: 'Verify flow and absence of leakage, escalate persistent restriction.',
  },
  {
    fault: 'Low / no AC outlet water flow',
    action: 'Check tank levels, pump status, visible valve position and flow indication. Do not change unknown valve positions or run pumps dry.',
    escalate: 'Immediately notify the Electrical Head / Operation Head for loss of cooling; verify restored flow against approved limit.',
  },
  {
    fault: 'Tank low / dirty water',
    action: 'Check level, cover and visible contamination from safe access. Request approved refill or cleaning, prevent contaminated supply under SOP.',
    escalate: 'Verify clean supply and level; escalate contamination or loss of supply. No tank entry.',
  },
  {
    fault: 'Dry earth pit',
    action: 'Record pit ID, water only if approved for that earthing design, using site SOP and keeping water away from electrical equipment.',
    escalate: 'Record action; escalate damaged conductors or persistent dryness. No pit entry.',
  },
  {
    fault: 'Fire panel fault / security / housekeeping',
    action: 'Record fire panel indication without reset or isolation; clear safe obstructions and report security faults.',
    escalate: 'Immediately notify fire technician and Electrical Head / Operation Head for fire faults; follow emergency SOP for fire.',
  },
];
