import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import Layout from './components/Layout';
import Login from './pages/Login';
import AccessDenied from './pages/AccessDenied';
import Dashboard from './pages/Dashboard';
import StudentDashboard from './pages/StudentDashboard';
import TeacherDashboard from './pages/TeacherDashboard';
import StaffDashboard from './pages/StaffDashboard';
import TeacherAbsence from './pages/TeacherAbsence';
import Departements from './pages/Departements';
import Specialites from './pages/Specialites';
import Matieres from './pages/Matieres';
import Groupes from './pages/Groupes';
import Salles from './pages/Salles';
import Profile from './pages/Profile';
import AdminUsers from './pages/AdminUsers';
import AdminRoles from './pages/AdminRoles';
import Users from './pages/Users';
import Notifications from './pages/Notifications';
import StudentAbsences from './pages/StudentAbsences';
import StudentGrades from './pages/StudentGrades';
import MessagingInbox from './pages/MessagingInbox';
import MessagingThread from './pages/MessagingThread';
import AdminDirectors from './pages/AdminDirectors';
import DirectorDashboard from './pages/DirectorDashboard';
import ScheduleProposals from './pages/ScheduleProposals';
import DepartmentScheduleEditor from './pages/DepartmentScheduleEditor';
import MasterAdmissions from './pages/MasterAdmissions';
import ApplyMaster from './pages/ApplyMaster';
import MasterSettings from './pages/MasterSettings';
import MyClass from './pages/MyClass';
import SpecialtyRequest from './pages/SpecialtyRequest';
import AdminSpecialtyRequests from './pages/AdminSpecialtyRequests';
import AdminTaskManagement from './pages/AdminTaskManagement';
import AdminTaskManagementModern from './pages/AdminTaskManagementModern';
import StaffTasksDashboard from './pages/StaffTasksDashboard';
import AdminMessaging from './pages/AdminMessaging';
import NotificationsPage from './pages/NotificationsPage';
import NotificationPreferences from './pages/NotificationPreferences';
import AdminBulkNotifications from './pages/AdminBulkNotifications';
import ScheduleManagement from './pages/admin/schedule/ScheduleManagement';
import AdminTeacherAbsences from './pages/admin/AdminTeacherAbsences';
import AdminAttendanceDashboard from './pages/admin/AdminAttendanceDashboard';
import StudentScheduleView from './pages/student/StudentScheduleView';
import TeacherScheduleView from './pages/teacher/TeacherScheduleView';
import TeacherSessions from './pages/teacher/TeacherSessions';
import TeacherGroups from './pages/teacher/TeacherGroups';
import TeacherGroupDetails from './pages/teacher/TeacherGroupDetails';
import TeacherStudentProfile from './pages/teacher/TeacherStudentProfile';
import TeacherCourses from './pages/teacher/TeacherCourses';
import TeacherAttendance from './pages/teacher/TeacherAttendance';
import TeacherGrades from './pages/teacher/TeacherGrades';
import TeacherExams from './pages/teacher/TeacherExams';
import TeacherAbsenceRequest from './pages/teacher/TeacherAbsenceRequest';
import TeacherExcuseManagement from './pages/teacher/TeacherExcuseManagement';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import RoleRoute from './components/RoleRoute';
import AuthProvider from './context/AuthProvider';
import ErrorBoundary from './components/ErrorBoundary';

function App() {
  return (
    <ErrorBoundary message="Une erreur critique est survenue dans l'application. Veuillez recharger la page.">
      <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AuthProvider>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/access-denied" element={<AccessDenied />} />
          
          {/* Protected routes - ALL AUTHENTICATED USERS */}
          <Route element={<ProtectedRoute />}>
            {/* Dashboard - visible to all authenticated users */}
            <Route
              path="/"
              element={
                <Layout>
                  <Dashboard />
                </Layout>
              }
            />
            
            {/* Profile - accessible to all */}
            <Route
              path="/profil"
              element={
                <Layout>
                  <Profile />
                </Layout>
              }
            />

            {/* Notifications - accessible to all */}
            <Route
              path="/notifications"
              element={
                <Layout>
                  <NotificationsPage />
                </Layout>
              }
            />
            <Route
              path="/notifications/preferences"
              element={
                <Layout>
                  <NotificationPreferences />
                </Layout>
              }
            />

            {/* Referential Management - ONLY for Admin and Staff */}
            <Route element={<RoleRoute allowedRoles={['admin', 'staff']} />}>
              <Route
                path="/departements"
                element={
                  <Layout>
                    <Departements />
                  </Layout>
                }
              />
              <Route
                path="/specialites"
                element={
                  <Layout>
                    <Specialites />
                  </Layout>
                }
              />
              <Route
                path="/matieres"
                element={
                  <Layout>
                    <Matieres />
                  </Layout>
                }
              />
              <Route
                path="/groupes"
                element={
                  <Layout>
                    <Groupes />
                  </Layout>
                }
              />
              <Route
                path="/salles"
                element={
                  <Layout>
                    <Salles />
                  </Layout>
                }
              />
              <Route
                path="/admin/schedule"
                element={
                  <Layout>
                    <ScheduleManagement />
                  </Layout>
                }
              />
            </Route>

            {/* Messaging - accessible to students, teachers, staff */}
            <Route element={<RoleRoute allowedRoles={['student', 'teacher', 'staff', 'admin']} />}>
              <Route
                path="/messaging"
                element={
                  <Layout>
                    <MessagingInbox />
                  </Layout>
                }
              />
              <Route
                path="/messaging/:threadId"
                element={
                  <Layout>
                    <MessagingThread />
                  </Layout>
                }
              />
            </Route>

            {/* Student ONLY routes */}
            <Route element={<RoleRoute allowedRoles={['student']} />}>
              <Route
                path="/my-class"
                element={
                  <Layout>
                    <MyClass />
                  </Layout>
                }
              />
              <Route
                path="/notifications"
                element={
                  <Layout>
                    <Notifications />
                  </Layout>
                }
              />
              <Route
                path="/absences"
                element={
                  <Layout>
                    <StudentAbsences />
                  </Layout>
                }
              />
              <Route
                path="/grades"
                element={
                  <Layout>
                    <StudentGrades />
                  </Layout>
                }
              />
              <Route
                path="/apply-master"
                element={
                  <Layout>
                    <ApplyMaster />
                  </Layout>
                }
              />
              <Route
                path="/specialty-request"
                element={
                  <Layout>
                    <SpecialtyRequest />
                  </Layout>
                }
              />
              <Route
                path="/my-schedule"
                element={
                  <Layout>
                    <StudentScheduleView />
                  </Layout>
                }
              />
            </Route>

            {/* Teacher ONLY routes */}
            <Route element={<RoleRoute allowedRoles={['teacher']} />}>
              <Route
                path="/teacher/absences"
                element={
                  <Layout>
                    <TeacherAbsence />
                  </Layout>
                }
              />
              <Route
                path="/teacher/courses"
                element={
                  <Layout>
                    <TeacherCourses />
                  </Layout>
                }
              />
              <Route
                path="/teacher/schedule"
                element={
                  <Layout>
                    <TeacherScheduleView />
                  </Layout>
                }
              />
              <Route
                path="/teacher/grades"
                element={
                  <Layout>
                    <TeacherGrades />
                  </Layout>
                }
              />
              <Route
                path="/teacher/sessions"
                element={
                  <Layout>
                    <TeacherSessions />
                  </Layout>
                }
              />
              <Route
                path="/teacher/groups"
                element={
                  <Layout>
                    <TeacherGroups />
                  </Layout>
                }
              />
              <Route
                path="/teacher/groups/:groupId"
                element={
                  <Layout>
                    <TeacherGroupDetails />
                  </Layout>
                }
              />
              <Route
                path="/teacher/students/:studentId"
                element={
                  <Layout>
                    <TeacherStudentProfile />
                  </Layout>
                }
              />
              <Route
                path="/teacher/attendance"
                element={
                  <Layout>
                    <TeacherAttendance />
                  </Layout>
                }
              />
              <Route
                path="/teacher/request-absence"
                element={
                  <Layout>
                    <TeacherAbsenceRequest />
                  </Layout>
                }
              />
              <Route
                path="/teacher/exams"
                element={
                  <Layout>
                    <TeacherExams />
                  </Layout>
                }
              />
              <Route
                path="/teacher/excuse-management"
                element={
                  <Layout>
                    <TeacherExcuseManagement />
                  </Layout>
                }
              />
            </Route>

            {/* Director routes */}
            <Route element={<RoleRoute allowedRoles={['director', 'admin']} />}>
              <Route
                path="/director/dashboard"
                element={
                  <Layout>
                    <DirectorDashboard />
                  </Layout>
                }
              />
              <Route
                path="/director/proposals"
                element={
                  <Layout>
                    <ScheduleProposals />
                  </Layout>
                }
              />
              <Route
                path="/director/schedules"
                element={
                  <Layout>
                    <DepartmentScheduleEditor />
                  </Layout>
                }
              />
              <Route
                path="/director/admissions"
                element={
                  <Layout>
                    <MasterAdmissions />
                  </Layout>
                }
              />
            </Route>

            {/* Staff routes */}
            <Route element={<RoleRoute allowedRoles={['staff']} />}>
              <Route
                path="/staff/tasks"
                element={
                  <Layout>
                    <StaffTasksDashboard />
                  </Layout>
                }
              />
            </Route>

            {/* Admin only routes */}
            <Route element={<AdminRoute />}>
              <Route
                path="/utilisateurs"
                element={
                  <Layout>
                    <Users />
                  </Layout>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <Layout>
                    <AdminUsers />
                  </Layout>
                }
              />
              <Route
                path="/admin/roles"
                element={
                  <Layout>
                    <AdminRoles />
                  </Layout>
                }
              />
              <Route
                path="/admin/directors"
                element={
                  <Layout>
                    <AdminDirectors />
                  </Layout>
                }
              />
              <Route
                path="/admin/master-settings"
                element={
                  <Layout>
                    <MasterSettings />
                  </Layout>
                }
              />
              <Route
                path="/admin/specialty-requests"
                element={
                  <Layout>
                    <AdminSpecialtyRequests />
                  </Layout>
                }
              />
              <Route
                path="/admin/task-management"
                element={
                  <Layout>
                    <AdminTaskManagementModern />
                  </Layout>
                }
              />
              <Route
                path="/admin/messaging"
                element={
                  <Layout>
                    <AdminMessaging />
                  </Layout>
                }
              />
              <Route
                path="/admin/bulk-notifications"
                element={
                  <Layout>
                    <AdminBulkNotifications />
                  </Layout>
                }
              />
              <Route
                path="/admin/teacher-absences"
                element={
                  <Layout>
                    <AdminTeacherAbsences />
                  </Layout>
                }
              />
              <Route
                path="/admin/attendance-overview"
                element={
                  <Layout>
                    <AdminAttendanceDashboard />
                  </Layout>
                }
              />
            </Route>
          </Route>

          {/* Catch all - redirect to home */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        
        <Toaster 
          position="top-right"
          toastOptions={{
            duration: 3000,
            style: {
              background: '#fff',
              color: '#333',
            },
            success: {
              iconTheme: {
                primary: '#10b981',
                secondary: '#fff',
              },
            },
            error: {
              iconTheme: {
                primary: '#ef4444',
                secondary: '#fff',
              },
            },
          }}
        />
        </AuthProvider>
      </Router>
    </ErrorBoundary>
  );
}

export default App;

