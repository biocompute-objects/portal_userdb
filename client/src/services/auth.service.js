// src/services/auth.servce.js

import axios from "axios";
import { storageKey } from "../basePath";

const USERS_URL = process.env.REACT_APP_USERDB_URL;
const BCODB_URL = process.env.REACT_APP_BCOAPI_URL;

function getCsrfToken() {
  const csrfToken = global.document.cookie.split("; ")
    .find(row => row.startsWith("csrftoken="))
    ?.split("=")[1];
  return csrfToken;
}

const register = (username, email, password) => {
  return axios.post(USERS_URL + "auth/register/", {
    "username": username,
    "email": email,
    "password": password,
    profile: {
      "username": username,
      public: true,
      affiliation: "",
      orcid: ""
    }
  });
};

const login = async (username, password) => {
  const response = await axios.post(USERS_URL + "auth/login/", {
    username,
    password,
  });
  if (response.data.token) {
    localStorage.setItem(storageKey("user"), JSON.stringify(response.data.user));
    localStorage.setItem(storageKey("token"), JSON.stringify(response.data.token));
  }
  return response.data;
};

const googleLogin = async (idToken) => {
  const csrfToken = getCsrfToken(); // Fetch the CSRF token
  const headers = {
    "Content-Type": "application/json",
    "X-CSRFToken": csrfToken // Include the CSRF token in the request header
  };

  try {
    const response = await axios.post(USERS_URL + "google/login/", {
      id_token: idToken
    }, { headers });

    if (response.data.token) {
      localStorage.setItem(storageKey("user"), JSON.stringify(response.data.user));
      localStorage.setItem(storageKey("token"), JSON.stringify(response.data.token));
    }
    return response.data;
  } catch (error) {
    console.error("Login failed:", error.response || error.message);
    throw error;
  }
};


const googleRegister = async (data) => {
  const response = await axios.post(USERS_URL + "google/register/", {
    data
  });
  return response;
};

const orcidLogIn = async (code) => {
  const response = await axios.get(`${USERS_URL}orcid/login/?code=${code}`)
  if (response.data.token) {
    localStorage.setItem(storageKey("user"), JSON.stringify(response.data.user));
    localStorage.setItem(storageKey("token"), JSON.stringify(response.data.token));
  }
  return response.data;
}

const orcidAdd = async (code) => {
  const response = await axios.post(`${USERS_URL}orcid/add/?code=${code}`, {},
    {
      headers: {
        "Authorization": `Bearer ${JSON.parse(localStorage.getItem(storageKey("token")))}`,
        "Content-Type": "application/json"
      }})
  if (response.data.token) {
    localStorage.setItem(storageKey("user"), JSON.stringify(response.data.user));
    localStorage.setItem(storageKey("token"), JSON.stringify(response.data.token));
  }
  return response.data;
}

const orcidRemove = async () => {
  const response = await axios.post(`${USERS_URL}orcid/remove/`, {},{
    headers: {
      "Authorization": `Bearer ${JSON.parse(localStorage.getItem(storageKey("token")))}`,
      "Content-Type": "application/json"
    }})
  if (response.data.token) {
    localStorage.setItem(storageKey("user"), JSON.stringify(response.data.user));
    localStorage.setItem(storageKey("token"), JSON.stringify(response.data.token));
  }
  return response.data;
}

const logout = async () => {
  const response = await axios.post(USERS_URL + "auth/logout/", {
    "token": JSON.parse(localStorage.getItem(storageKey("token")))
  }, {
    headers: {
      "Authorization": `Bearer ${JSON.parse(localStorage.getItem(storageKey("token")))}`,
      "Content-Type": "application/json"
    }
  })
  
  localStorage.removeItem(storageKey("user"));
  localStorage.removeItem(storageKey("token"));
  global.window.location.reload();
  return response
};

const account = async (data) => {
  const response = await axios.post(USERS_URL + "update_user/", {
    "username": data.username,
    "first_name": data.first_name,
    "last_name": data.last_name,
    "email": data.email,
    "affiliation": data.affiliation,
    "orcid": data.orcid,
    "public": data.public,
  }, {
    headers: {
      "Authorization": `Bearer ${JSON.parse(localStorage.getItem(storageKey("token")))}`,
      "Content-Type": "application/json"
    }
  });
  if (response.data.token) {
    localStorage.setItem(storageKey("user"), JSON.stringify(response.data.user));
  }
  return response.data;
};

const changePassword = (data) => {
  return axios.post(USERS_URL + "change_password/", {
    old_password: data.old_password,
    new_password: data.new_password,
  }, {
    headers: {
      "Authorization": `Bearer ${localStorage.getItem(storageKey("token"))}`,
      "Content-Type": "application/json"
    }
  })
};

const forgotPassword = async (email) => {
  const response = await axios.post(`${USERS_URL}password_reset/`, {
    email
  }, {
    headers: {
      "Content-Type": "application/json"
    }
  })
  return response
};

const resetPassword = async ({newPassword, token}) => {
  const response = await axios.post(`${USERS_URL}password_reset/confirm/`, {
    "password": newPassword,
    "token": token
  }, {
    headers: {
      "Content-Type": "application/json"
    }
  })
  return response
};

const userInfo = async () => {
  const response = await axios.post(USERS_URL + "user_info/", {}, {
    headers: {
      "Authorization": `Bearer ${JSON.parse(localStorage.getItem(storageKey("token")))}`,
      "Content-Type": "application/json"
    }
  });
  return response.data;
};

const searchBcodbUser = async ({username, public_hostname}) => {
  const response = await axios.get( `${public_hostname}/api/users/search/?username=${username}`, {
    headers: {
      "Authorization": `Bearer ${JSON.parse(localStorage.getItem(storageKey("token")))}`,
      "Content-Type": "application/json"
    }
  });
  return response;
}

const searchBcodbAPI = async ({publicHostname, quickSearch}) => {
  const response = await axios.get( `${publicHostname}/api/objects/?contents=${quickSearch}`, {
    headers: {
      "Authorization": `Bearer ${JSON.parse(localStorage.getItem(storageKey("token")))}`,
      "Content-Type": "application/json"
    }
  });
  return response;
}

const advSearchBcodbAPI = async (data) => {
  const response = await axios.post(data.public_hostname + "/api/objects/", {
    POST_api_objects_search: [
      {
        type: data.action,
        search: data.search
      }
    ]
  },{
    headers: {
      "Authorization": `Token ${data.token}`,
      "Content-Type": "application/json"
    }
  });
  return response;
}

const authenticateBcoDb = async (token, hostname) => {
  const response = await axios.post(`${hostname}/api/accounts/describe/`, {},{
    headers: {
      "Authorization": `Token ${token}`,
      "Content-Type": "application/json"
    }
  });
  return response.data;
};

const registerBcoDb = async (email, token) => {
  console.log(email, token, BCODB_URL);
  const response = await axios.post(`${BCODB_URL}auth/register/`, {
    "hostname": `${USERS_URL}`,
    "email": email,
    "token": token
  });
  return response
};

const addBcoDb = async (data) => {
  console.log(data);
  const response = await axios.post(`${USERS_URL}bcodb/add/`, {
    data
  }, {
    headers: {
      "Authorization": `Bearer ${JSON.parse(localStorage.getItem(storageKey("token")))}`,
      "Content-Type": "application/json"
    }
  });
  if (response.data.token) {
    localStorage.setItem(storageKey("user"), JSON.stringify(response.data.user));
    localStorage.setItem(storageKey("token"), JSON.stringify(response.data.token));
    global.window.location.reload();
  }
  return response
};

const removeBcoDb = async (database) => {
  console.log("Service", database)
  const response = await axios.post(`${USERS_URL}bcodb/remove/`, {
    database
  },{
    headers: {
      "Authorization": `Bearer ${JSON.parse(localStorage.getItem(storageKey("token")))}`,
      "Content-Type": "application/json"
    }
  });
  return response;
}

const resetToken = async (public_hostname, token) => {
  console.log("Service", public_hostname, token)
  const response = await axios.post(`${USERS_URL}bcodb/reset_token/`, {
    public_hostname, token
  },{
    headers: {
      "Authorization": `Bearer ${JSON.parse(localStorage.getItem(storageKey("token")))}`,
      "Content-Type": "application/json"
    }
  });
  return response;
}

const groupInfo = async (group_permissions, token, public_hostname) => {
  const response = await axios.post(`${public_hostname}/api/groups/group_info/`, {
    POST_api_groups_info: {
      names: group_permissions
    }
  }, {
    headers: {
      "Authorization": `Token ${token}`,
      "Content-Type": "application/json"
    }
  })
  return response;
}

const authService = {
  register,
  login,
  orcidAdd,
  orcidRemove,
  logout,
  account,
  changePassword,
  forgotPassword,
  resetPassword,
  googleLogin,
  googleRegister,
  userInfo,
  orcidLogIn,
  advSearchBcodbAPI,
  searchBcodbAPI,
  searchBcodbUser,
  authenticateBcoDb,
  registerBcoDb,
  addBcoDb,
  removeBcoDb,
  resetToken,
  groupInfo,
};

export default authService;