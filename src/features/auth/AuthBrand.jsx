import logo from '../../assets/logo.png'

/**
 * AuthBrand — the navy panel shared by the login and signup screens.
 * Kept to the mark and the wordmark only: a clean, quiet brand rail.
 */
export function AuthBrand() {
  return (
    <aside className="login__brand">
      <img className="login__mark" src={logo} alt="فصلي" />
      <h1 className="login__wordmark">فصلي</h1>
    </aside>
  )
}
