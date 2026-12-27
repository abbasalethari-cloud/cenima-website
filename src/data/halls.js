export const hallsData = {
  platinum: {
    key: 'platinum',
    label: 'Platinum Hall',
    icon: 'bxs-crown',
    name: 'Screen : Platinum',
    basePrice: 15,
    features: [
      { icon: 'bx-chair', text: 'Luxury Leather Recliners' },
      { icon: 'bx-volume-full', text: 'Dolby Atmos 3D Sound' },
      { icon: 'bx-dish', text: 'In-Seat Food & Drink Service' },
    ],
    occupied: ['B5', 'B6', 'C4', 'D7', 'E5', 'E6'],
  },
  gold: {
    key: 'gold',
    label: 'Gold Hall',
    icon: 'bxs-star',
    name: 'Screen : Gold',
    basePrice: 10,
    features: [
      { icon: 'bx-expand-alt', text: 'Extra Legroom Comfort' },
      { icon: 'bx-tv', text: '4K Laser Projection' },
      { icon: 'bx-cool', text: 'Climate Controlled Zone' },
    ],
    occupied: ['A3', 'A4', 'C6', 'C7', 'F2'],
  },
  silver: {
    key: 'silver',
    label: 'Silver Hall',
    icon: 'bx-film',
    name: 'Screen : Silver',
    basePrice: 5,
    features: [
      { icon: 'bx-happy', text: 'Cozy Standard Seating' },
      { icon: 'bx-speaker', text: 'Surround Digital Audio' },
      { icon: 'bx-purchase-tag', text: 'Best Value Tickets' },
    ],
    occupied: ['B2', 'B3', 'D4', 'D5', 'E8'],
  },
};
