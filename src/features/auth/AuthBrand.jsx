import logo from '../../assets/logo.png'

/**
 * AuthBrand — the navy panel shared by the login and signup screens.
 * The yellow logo alone carries the brand; no extra wordmark is needed.
 */
export function AuthBrand() {
  return (
    <aside className="login__brand">
      <img className="login__mark" src={logo} alt="نور" />
    </aside>
  )
}
