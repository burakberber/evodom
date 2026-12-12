const contexts = [
  'Rental deposit','Airport pickup','Mileage allowance','Fuel policy','Insurance excess',
  'Book sample','Edition details','Delivery time','Return policy','Audiobook duration'
]
const hypotheses = [
  ['Repeated opens','Keep the full section expanded'],
  ['Frequent returns from checkout','Repeat a summary beside the primary action'],
  ['Repeated searches','Add a shortcut beside search results'],
  ['Rapid scrolling past the section','Test a shorter heading and one-line answer'],
  ['Long pauses before continuing','Put the essential fact first'],
  ['Switching between items','Add a comparison row'],
  ['Repeated taps on static text','Offer an accessible explanation on tap'],
  ['Low mobile visibility','Place the summary above the first screen break'],
  ['Scrolling back to the same section','Add a jump link from the bottom'],
  ['Frequent zoom gestures','Test larger type and more spacing'],
  ['Support searches after reading','Add a relevant FAQ link'],
  ['Long reading followed by exit','Test a worked example'],
  ['Repeated visits with no action','Restore the previously opened section'],
  ['Opening multiple related panels','Group related facts together'],
  ['Frequent keyboard navigation','Add a skip link to the section'],
  ['Clicks on adjacent icons','Add a descriptive text label'],
  ['Missing details on smaller screens','Replace horizontal overflow with stacked rows'],
  ['Repeated language toggles','Offer a plain-language version'],
  ['Repeated scrolling between price and terms','Place related costs next to the total'],
  ['Visitors leave after reading','Test a contextual next step below the section']
]
const select = document.getElementById('context')
for (const context of contexts) select.add(new Option(context,context))
select.onchange = () => {
  document.getElementById('ideas').replaceChildren(...hypotheses.map(([signal,action]) => {
    const li = document.createElement('li')
    li.textContent = signal + ' · ' + action + ' for ' + select.value.toLowerCase() + '.'
    return li
  }))
}
select.onchange()
