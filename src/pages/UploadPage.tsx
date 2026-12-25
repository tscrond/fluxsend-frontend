import { useCallback, useRef, useState } from 'react';
import { Box, Button, Paper, TextField, Typography } from '@mui/material';
import { Upload } from 'lucide-react';
import UploadsPanel from '@/components/UploadsPanel';
import { useUploadManager } from '@/hooks/useUploadManager';

export default function UploadPage() {
  const [dragging, setDragging] = useState(false);
  const [folder, setFolder] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const { enqueueUploads, activeCount, failedCount, completedCount } = useUploadManager();

  const addFiles = useCallback((files: FileList | File[]) => {
    const nextFiles = Array.from(files);
    if (nextFiles.length === 0) return;

    enqueueUploads({
      files: nextFiles,
      source: 'upload-page',
      target: { kind: 'personal', folder: folder.trim() || undefined },
    });

    if (inputRef.current) inputRef.current.value = '';
  }, [enqueueUploads, folder]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length > 0) {
      addFiles(e.dataTransfer.files);
    }
  }, [addFiles]);

  return (
    <div>
      <div className="mb-6">
        <Typography variant="h4" component="h1">Uploads</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Queue personal uploads here and keep tracking every upload while you navigate the app.
        </Typography>
      </div>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Paper variant="outlined" sx={{ p: 2, minWidth: 160 }}>
          <Typography variant="caption" color="text.secondary">Active</Typography>
          <Typography variant="h5">{activeCount}</Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, minWidth: 160 }}>
          <Typography variant="caption" color="text.secondary">Need attention</Typography>
          <Typography variant="h5">{failedCount}</Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, minWidth: 160 }}>
          <Typography variant="caption" color="text.secondary">Completed this session</Typography>
          <Typography variant="h5">{completedCount}</Typography>
        </Paper>
      </Box>

      <TextField
        size="small"
        label="Destination folder (optional)"
        placeholder="e.g. work/docs"
        value={folder}
        onChange={(e) => setFolder(e.target.value)}
        sx={{ maxWidth: 360, mb: 3 }}
        fullWidth
        helperText="Leave empty to upload to Root. Use / to nest folders (max 3 levels)."
      />

      <Paper
        variant="outlined"
        sx={{
          p: { xs: 3, sm: 6 },
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          borderStyle: 'dashed',
          borderWidth: 2,
          borderColor: dragging ? 'primary.main' : 'divider',
          bgcolor: dragging ? 'action.selected' : 'background.paper',
          transform: dragging ? 'scale(1.006)' : 'scale(1)',
          transition: 'border-color var(--motion-normal) var(--motion-ease), background-color var(--motion-normal) var(--motion-ease), transform var(--motion-fast) var(--motion-ease)',
        }}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <Box
          sx={{
            width: 64,
            height: 64,
            mb: 3,
            display: 'grid',
            placeItems: 'center',
            borderRadius: '50%',
            bgcolor: 'action.selected',
            color: 'secondary.main',
          }}
        >
          <Upload size={30} aria-hidden="true" />
        </Box>
        <Typography variant="h5" component="h2">Select or drop files</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 3, maxWidth: 520 }}>
          Files start uploading immediately in the background. You can keep browsing the app and manage progress from here or the global uploads drawer.
        </Typography>
        <Button variant="contained" startIcon={<Upload size={16} />} onClick={() => inputRef.current?.click()}>
          Add files
        </Button>
      </Paper>

      <Box sx={{ mt: 4 }}>
        <UploadsPanel />
      </Box>
    </div>
  );
}
