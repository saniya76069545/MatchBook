import { useState } from 'react';
import './App.css';
import Home from './home';

function App() {
  const [isRegister, setIsRegister] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  if (isLoggedIn) {
    return <Home onLogout={() => setIsLoggedIn(false)} />;
  }

  return (
    <div className="container">
      <div className="login-box">

        <h1>
          {isRegister ? 'Create Account' : 'Welcome Back'}
        </h1>

        <p>
          {isRegister
            ? 'Register to get started'
            : 'Please login to continue'}
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            alert(
              isRegister
                ? 'Registration successful!'
                : 'Login successful!'
            );
            setIsLoggedIn(true);
          }}
        >

          {isRegister && (
            <input
              type="text"
              placeholder="Enter your name"
              required
            />
          )}

          <input
            type="email"
            placeholder="Enter your email"
            required
          />

          <input
            type="password"
            placeholder="Enter your password"
            required
          />

          <button type="submit">
            {isRegister ? 'Register' : 'Login'}
          </button>

        </form>

        <p>
          {isRegister
            ? 'Already have an account?'
            : "Don't have an account?"}
        </p>

        <button
          onClick={() => setIsRegister(!isRegister)}
        >
          {isRegister ? 'Login Here' : 'Register Here'}
        </button>

      </div>
    </div>
  );
}

export default App;