export function ContextHelp({title="Help",children}:{title?:string;children:React.ReactNode}){return <details className="pro-context-help"><summary>{title}</summary><div>{children}</div></details>}
