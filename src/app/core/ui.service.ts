import { Injectable, inject } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';

@Injectable({ providedIn: 'root' })
export class Ui {
  private toasts = inject(ToastController);
  private alerts = inject(AlertController);

  async toast(message: string, color = 'success') {
    (await this.toasts.create({ message, color, duration: color === 'danger' ? 4000 : 1800, position: 'top' })).present();
  }

  /** Run a task and show any error. Returns true on success. */
  async run(task: () => Promise<unknown>, ok?: string): Promise<boolean> {
    try {
      await task();
      if (ok) this.toast(ok);
      return true;
    } catch (e) {
      this.toast((e as Error).message, 'danger');
      return false;
    }
  }

  async confirm(header: string, message: string, action = 'Yes'): Promise<boolean> {
    const a = await this.alerts.create({
      header, message, buttons: [{ text: 'Cancel', role: 'cancel' }, { text: action, role: 'confirm' }],
    });
    await a.present();
    return (await a.onDidDismiss()).role === 'confirm';
  }
}
