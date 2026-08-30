import { useOutletContext } from 'react-router-dom';
import FileManagerTab from '../../components/FileManagerTab';

export default function LibraryRoute() {
  const { fileManager } = useOutletContext();

  return (
    <FileManagerTab
      // Upload
      isAddingSubject={fileManager.isAddingSubject}
      selectedSubject={fileManager.selectedSubject}
      handleSubjectChange={fileManager.handleSubjectChange}
      subjects={fileManager.subjects}
      newSubject={fileManager.newSubject}
      setNewSubject={fileManager.setNewSubject}
      selectedFiles={fileManager.selectedFiles}
      setSelectedFiles={fileManager.setSelectedFiles}
      resetUploadState={fileManager.resetUploadState}
      handleFileUpload={fileManager.handleFileUpload}
      uploadState={fileManager.uploadState}
      uploadProgress={fileManager.uploadProgress}
      uploadError={fileManager.uploadError}
      uploadedFolder={fileManager.uploadedFolder}
      // File listing
      searchQuery={fileManager.searchQuery}
      setSearchQuery={fileManager.setSearchQuery}
      isLoadingFiles={fileManager.isLoadingFiles}
      uploadedFiles={fileManager.uploadedFiles}
      expandedFolders={fileManager.expandedFolders}
      setExpandedFolders={fileManager.setExpandedFolders}
      // Actions
      handleDownload={fileManager.handleDownload}
      fetchUserFiles={fileManager.fetchUserFiles}
      initiateDelete={fileManager.initiateDelete}
      handleGetFileUrl={fileManager.handleGetFileUrl}
    />
  );
}
