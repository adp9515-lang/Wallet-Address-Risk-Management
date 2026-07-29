/**
 * Curated demo addresses.
 *
 * contract.md defines GET /api/demo for this, but the backend does not exist
 * yet, so the list is hardcoded here in the shape that endpoint will return.
 * Adding an entry is adding an array item -- DemoPicker iterates, and nothing
 * in the component knows how many there are.
 *
 * When /api/demo lands, replace this constant with a fetch; the component does
 * not need to change.
 */

export const DEMO_ADDRESSES = [
  {
    id: 'conti',
    address: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa',
    label: 'Conti (ransomware)',
  },
];
