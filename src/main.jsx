import React, {useEffect, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter, NavLink, useLocation} from 'react-router-dom'
import Charts from './Charts.jsx'
import './style.css'

const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const pages = {'/':'Dashboard','/assignments':'Assignments','/preferences':'Preferences','/timetable':'Timetable','/analytics':'Analytics'}
async function api(path, method='GET', body) {
  const response = await fetch('/api/'+path, {method, headers:body ? {'Content-Type':'application/json'} : {}, body:body && JSON.stringify(body)})
  if (!response.ok) {
    const data = await response.json().catch(()=>({}))
    throw new Error(typeof data.detail==='string' ? data.detail : data.detail?.[0]?.msg || 'Unable to complete this request.')
  }
  return response.json()
}
function Field({label,name,choices,value,...props}) {
  return <label>{label}{choices ? <select name={name} defaultValue={value} required>{choices.map(([key,title])=><option key={key} value={key}>{title}</option>)}</select> :
    <input required name={name} defaultValue={value} {...props}/>}</label>
}
function Editor({title,resource,save,children,action}) {
  async function submit(e) {
    e.preventDefault()
    const form=e.currentTarget
    if(await save(resource,'POST',Object.fromEntries(new FormData(form)))) form.reset()
  }
  return <section><h2>{title}</h2><form onSubmit={submit}>{children}<button>{action}</button></form></section>
}
function MeetingFields({start,end}) {
  return <><Field label="Day" name="day_of_week" choices={days.map((d,i)=>[i,d])}/><div className="pair"><Field label="Starts" name="start_time" type="time" value={start}/><Field label="Ends" name="end_time" type="time" value={end}/></div></>
}
function Items({rows,resource,save}) {
  return <ul>{rows.map(row=><li key={row.id}><div><strong>{row.subject_name||row.club_name||row.title}</strong>
    {row.start_time && <small>{days[row.day_of_week]} · {row.start_time} – {row.end_time}</small>}
    {row.title && <small>{row.completed?'Completed':'Open'} · Due {row.deadline.replace('T',' ')} · {row.estimated_hours}h · Priority {row.priority}</small>}</div>
    <div className="actions">{row.title && !row.completed && <button onClick={()=>save(resource+'/'+row.id+'/complete','POST')}>Complete</button>}
    <button className="quiet" aria-label={'Delete '+(row.subject_name||row.club_name||row.title)} onClick={()=>save(resource+'/'+row.id,'DELETE')}>Delete</button></div></li>)}</ul>
}
function Planner({uid,path,busy,setBusy}) {
  const [data,setData]=useState(null), [error,setError]=useState(''), [profile,setProfile]=useState(''), [generated,setGenerated]=useState(null), [revision,refresh]=useState(0)
  useEffect(()=>{
    let active=true
    api(uid+'/state').then(d=>{if(active)setData(d)}).catch(e=>{if(active)setError(e.message)})
    return ()=>{active=false}
  },[uid,revision])
  useEffect(()=>{
    if(path!=='/preferences')return
    let active=true
    api(uid+'/profile').then(p=>{if(active)setProfile(p)}).catch(e=>{if(active)setError(e.message)})
    return ()=>{active=false}
  },[uid,path,revision])
  async function save(route,method,body) {
    if(busy)return false
    setBusy(true);setError('')
    try {
      const result=await api(uid+'/'+route,method,body)
      if(route==='schedule')setGenerated(result)
      refresh(n=>n+1)
      return true
    } catch(e){setError(e.message);return false} finally {setBusy(false)}
  }
  const schedule=generated||data?.schedule
  const pref=data?.preferences[0]||{}
  return <>{error && <p role="alert">{error} <button onClick={()=>{setError('');refresh(n=>n+1)}}>Retry loading</button></p>}
    {!data ? <p role="status">Loading your planner…</p> : <fieldset disabled={busy}>
    {path==='/' && <div className="cards">{['subjects','classes','clubs'].map(resource=><article key={resource}>
      {resource==='subjects' && <Editor title="Subjects" resource={resource} save={save} action="Add subject"><Field label="Subject name" name="subject_name" maxLength={100}/></Editor>}
      {resource==='classes' && (data.subjects.length ? <Editor title="College classes" resource={resource} save={save} action="Add class"><Field label="Subject" name="subject_name" choices={data.subjects.map(s=>[s.subject_name,s.subject_name])}/><MeetingFields start="09:00" end="10:30"/></Editor> : <><h2>College classes</h2><p>Add a subject to schedule a class.</p></>)}
      {resource==='clubs' && <Editor title="Clubs" resource={resource} save={save} action="Add club"><Field label="Club name" name="club_name" maxLength={100}/><MeetingFields start="16:00" end="17:30"/></Editor>}
      <Items rows={data[resource]} resource={resource} save={save}/></article>)}</div>}
    {path==='/assignments' && <div className="cards"><article><Editor title="New assignment" resource="assignments" action="Save assignment" save={save}>
      <Field label="Title" name="title" maxLength={100}/><Field label="Deadline" name="deadline" type="datetime-local"/><Field label="Estimated hours" name="estimated_hours" type="number" min="1" max="40" value="3"/><Field label="Priority" name="priority" type="number" min="1" max="5" value="3"/></Editor></article><article><h2>Your assignments</h2>{!data.assignments.length && <p>No assignments yet.</p>}<Items rows={data.assignments} resource="assignments" save={save}/></article></div>}
    {path==='/preferences' && <div className="cards"><article><Editor key={JSON.stringify(pref)} title="Daily targets" resource="preferences" action="Save preferences" save={save}>
      {Object.entries({sleep_hours:['Sleep hours',4,10,8],gym_hours:['Gym hours',0,3,1],study_hours_per_day:['Study hours',1,10,4]}).map(([key,[label,min,max,value]])=><Field key={key} label={label} name={key} type="number" step=".5" min={min} max={max} value={pref[key]??value}/>)}
      <Field label="Preferred study time" name="preferred_study_time" value={pref.preferred_study_time||'Night'} choices={['Morning','Afternoon','Night'].map(v=>[v,v])}/></Editor></article><article><h2>Learner profile</h2><p>{profile||'Loading profile…'}</p></article></div>}
    {path==='/timetable' && <article><button onClick={()=>save('schedule','POST')}>{busy?'Generating…':'Generate weekly schedule'}</button>{schedule && <><h2>Weekly timetable</h2><p>Productivity score · {schedule.score}/100 {schedule.profile && ' · '+schedule.profile}</p><div className="scroll"><table><thead><tr><th>Hour</th>{days.map(d=><th key={d}>{d}</th>)}</tr></thead><tbody>{Array.from({length:24},(_,h)=><tr key={h}><th>{String(h).padStart(2,'0')}:00</th>{schedule.grid.map((day,d)=><td key={d}><strong>{day[h].activity}</strong><small>{day[h].details}</small></td>)}</tr>)}</tbody></table></div>{[...(schedule.warnings||[]),...(schedule.suggestions||[])].map((s,i)=><p key={i}>{s}</p>)}</>}</article>}
    {path==='/analytics' && (schedule ? <Charts schedule={schedule} data={data}/> : <article>Generate a timetable to see your analytics.</article>)}
    </fieldset>}</>
}
function App(){
  const [users,setUsers]=useState([]),[uid,setUid]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[attempt,retry]=useState(0)
  const path=useLocation().pathname
  useEffect(()=>{let active=true
    api('users').then(list=>{if(active){setUsers(list);setUid(list[0]?.id||'');setError(list.length?'':'No student profiles found.')}}).catch(e=>{if(active)setError(e.message)})
    return ()=>{active=false}
  },[attempt])
  return <><header><b>FlowState</b><label>Student profile <select disabled={busy||!users.length} value={uid} onChange={e=>setUid(e.target.value)}>{users.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label></header>
    <nav>{Object.entries(pages).map(([url,name])=><NavLink end to={url} key={url}>{name}</NavLink>)}</nav>
    <main><h1>{pages[path]||'Page not found'}</h1>{error ? <p role="alert">{error} <button onClick={()=>{setError('');retry(n=>n+1)}}>Retry</button></p> : uid ? <Planner key={uid} uid={uid} path={path} busy={busy} setBusy={setBusy}/> : <p role="status">Loading student profiles…</p>}</main></>
}
createRoot(document.querySelector('#root')).render(<BrowserRouter><App/></BrowserRouter>)
