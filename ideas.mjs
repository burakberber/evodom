import {categories, defaults, catalog, plan} from './planner.mjs'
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
const get = id => document.getElementById(id)
const select = get('context')
for (const context of contexts) select.add(new Option(context,context))
const inputs=categories.map((name,i)=>{
  const label=document.createElement('label')
  const input=document.createElement('input')
  input.type='range'
  input.min=0
  input.max=10
  input.value=defaults[i]
  input.oninput=update
  const caption=document.createElement('span')
  caption.textContent=name
  label.append(caption,input,document.createElement('output'))
  get('weights').append(label)
  return input
})
function tactic(id) {
  const [signal,action]=hypotheses[id]
  const {cost,mask}=catalog[id]
  const item=document.createElement('li')
  item.textContent=signal+' · '+action+' for '+select.value.toLowerCase()+'.'
  const meta=document.createElement('small')
  meta.textContent=cost+(cost===1?' pt · ':' pts · ')+categories.filter((_,i)=>mask&(1<<i)).join(' + ')
  item.append(meta)
  return item
}
function update(){
  const weights=inputs.map(input=>{
    input.nextElementSibling.textContent=input.value
    return input.valueAsNumber
  })
  const budget=get('budget').valueAsNumber
  get('budgetValue').textContent=budget
  const r=plan(weights,budget)
  get('shortlist').replaceChildren(...r.ids.map(tactic))
  get('planResult').textContent=r.ids.length?
    r.score+' / '+r.possible+' priority points · '+r.cost+' / '+budget+' effort':
    r.possible?'No matching tactic fits this budget.':'Set at least one priority above zero.'
  get('planNote').textContent=r.ids.length?
    'Choosing the highest immediate gain per effort point covers '+r.baseline.score+' priority points.':''
}
select.onchange=()=>{
  get('ideas').replaceChildren(...catalog.map(({id})=>tactic(id)))
  update()
}
get('budget').oninput=update
get('resetPlan').onclick=()=>{
  inputs.forEach((input,i)=>input.value=defaults[i])
  get('budget').value=5
  select.selectedIndex=0
  select.onchange()
}
select.onchange()
function reveal(){
  if(location.hash==='#library')get('library').open=true
}
addEventListener('hashchange',reveal)
document.querySelector('a[href="#library"]').addEventListener('click',()=>get('library').open=true)
reveal()
