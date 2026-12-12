export function recommend(signal) {
  if (signal.clicked) return signal.read ? 'description' : 'complete'
  if (signal.priceChecks >= 2 || signal.priceMs >= 1000) return 'price'
  if (signal.scrolled && !signal.seen) return 'placement'
  if (signal.approached && signal.hoverMs >= 800) return 'context'
  if (signal.read || signal.descriptionMs >= 1000) return 'description'
  if (signal.travel >= 80 || signal.activeMs >= 1500) return 'emphasis'
  return 'hold'
}

export function explanation(signal, label) {
  return {
    description: signal.clicked ? 'Description opened before the click. Test showing it from the start.' :
      'The visitor explored the description. Keep it open and show the total on the button.',
    price: signal.priceChecks >= 2 ? 'Two price checks. Keep the breakdown beside the action.' : 'The visitor paused at the price. Reveal the breakdown beside the action.',
    placement: 'The visitor scrolled without seeing the action. Move it next to the title.',
    context: 'The visitor paused near ' + label + '. Show the key terms and total at the decision point.',
    emphasis: 'The visitor explored the offer without clicking. Try a higher-contrast action with the total.',
    complete: 'The visitor already clicked. Keep the existing action.',
    hold: 'Too little activity for a change. Try opening the description or pausing over the action.'
  }[recommend(signal)]
}
