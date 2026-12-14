import { useNavigate } from 'react-router-dom';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useWindows } from '../os/WindowManager';

export default function NotFoundApp({ windowId }: { windowId: string }) {
  const { closeWindow } = useWindows();
  const navigate = useNavigate();

  return (
    <div className="placeholder">
      <Icon name="error" size={32} />
      <div>
        <h1>Cannot find file</h1>
        <p>
          Cannot find the file or one of its components. Make sure the path and filename are
          correct and that all required libraries are available.
        </p>
        <div className="placeholder__buttons">
          <Button
            className="btn98--default"
            onClick={() => {
              closeWindow(windowId);
              navigate('/');
            }}
          >
            OK
          </Button>
        </div>
      </div>
    </div>
  );
}
