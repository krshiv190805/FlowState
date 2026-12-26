import React,{useEffect,useRef,useState} from 'react'
const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
function Chart({title,traces}){
  const ref=useRef(null),[failed,setFailed]=useState(false)
  useEffect(()=>{
    const element=ref.current
    let active=true, plot
    import('plotly.js-dist-min').then(({default:Plotly})=>{
      if(!active)return
      plot=Plotly
      return plot.react(element,traces,{title:{text:title},autosize:true,barmode:'stack',margin:{l:45,r:24,t:64,b:64}}, {responsive:true,displayModeBar:false})
    }).catch(()=>{if(active)setFailed(true)})
    return ()=>{active=false;plot?.purge(element)}
  },[title,traces])
  return <article>{failed && <p role="alert">Unable to load chart.</p>}<div ref={ref} aria-label={title}/></article>
}
export default function Charts({schedule,data}){
  const activities=['Study','Class','Club','Gym','Sleep','Free Time']
  const daily=activities.map(name=>schedule.grid.map(day=>day.filter(slot=>slot.activity===name).length))
  const totals=daily.map(row=>row.reduce((sum,n)=>sum+n,0))
  const subjects=new Map(data.subjects.map(s=>[s.subject_name,0]))
  subjects.set('General/Other',0)
  for(const slot of schedule.grid.flat()){
    if(slot.activity!=='Study')continue
    const subject=data.subjects.find(s=>slot.details.toLowerCase().includes(s.subject_name.toLowerCase()))?.subject_name||'General/Other'
    subjects.set(subject,subjects.get(subject)+1)
  }
  return <><p>Weekly study · {totals[0]}h　 Free time · {totals[5]}h　 Completed assignments · {data.assignments.filter(a=>a.completed).length}</p><div className="cards charts">
    <Chart title="Weekly time distribution" traces={[{type:'pie',hole:.45,labels:activities,values:totals}]}/>
    <Chart title="Daily time allocation" traces={activities.map((name,i)=>({type:'bar',name,x:days,y:daily[i]}))}/>
    <Chart title="Productivity score" traces={[{type:'indicator',mode:'gauge+number',value:Number(schedule.score),gauge:{axis:{range:[0,100]}}}]}/>
    <Chart title="Study hours by subject" traces={[{type:'bar',x:[...subjects.keys()],y:[...subjects.values()]}]}/></div></>
}
