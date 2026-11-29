import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { RoleId } from './auth.models';
import { AuthService } from './auth.service';

/** Only signed-in users; others go to /login (keeping the requested URL). */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureSession().pipe(
    map((user) =>
      user ? true : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }),
    ),
  );
};

/** Signed-in users with one of the given roles; others go to the dashboard. */
export const roleGuard =
  (...roles: RoleId[]): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    return auth
      .ensureSession()
      .pipe(map((user) => (user && roles.includes(user.roleId) ? true : router.createUrlTree(['/dashboard']))));
  };

/** Only signed-out users (the login page); signed-in users go to the dashboard. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureSession().pipe(map((user) => (user ? router.createUrlTree(['/dashboard']) : true)));
};
