export function upgradeSession(session,bank){
  if(!session?.questions)return
  const byId=new Map(bank.map(q=>[q.id,q]))
  session.questions=session.questions.map((old,index)=>{
    const current=byId.get(old.id)
    if(!current)return old
    const image=old.image||current.image
    if(old.options.length===4||current.options.length!==4)return {...old,image}
    const options=Array.from(new Set([...old.options,...current.options]))
    if(options.length===4)return {...old,options,image}
    // Keep answered snapshots exactly as the learner saw them.
    if(Object.hasOwn(session.answers,index))return {...old,image}
    return {...old,...current}
  })
}
